-- Spectator state is separate from graded answers. Negotiation and presence do not go into WAL.
alter table public.live_rooms add column spectator_mode boolean not null default false;
create unlogged table public.live_spectator_presence (
 room_id uuid not null references public.live_rooms on delete cascade,
 player_id uuid primary key references public.live_players on delete cascade,
 ready_until timestamptz not null,
 last_selected timestamptz
);
create index live_spectator_presence_room on public.live_spectator_presence(room_id);
create sequence public.live_spectator_epochs;
create unlogged table public.live_spectator_links (
 room_id uuid primary key references public.live_rooms on delete cascade,
 viewer_id uuid not null,
 viewer_until timestamptz not null,
 epoch bigint not null default nextval('public.live_spectator_epochs'),
 question_index integer,
 player_id uuid references public.live_players on delete cascade,
 relay_key text,
 offer text,
 answer text,
 signal_until timestamptz
);
alter table public.live_spectator_links enable row level security;
alter table public.live_spectator_presence enable row level security;
revoke all on public.live_spectator_links,public.live_spectator_presence from public, anon, authenticated;
grant select,insert,update,delete on public.live_spectator_links,public.live_spectator_presence to service_role;
revoke all on sequence public.live_spectator_epochs from public, anon, authenticated;
grant usage on sequence public.live_spectator_epochs to service_role;

-- Expiration is also checked synchronously on every poll. Prune abandoned rooms even if
-- the class closes all browser tabs at once. Isolated test databases may not have pg_cron.
do $maintenance$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('live-spectator-expiry','*/5 * * * *',
    $job$delete from public.live_spectator_links where viewer_until<now();
         update public.live_spectator_links set offer=null, answer=null, signal_until=null where signal_until<now();
         delete from public.live_spectator_presence where ready_until<now()-interval '1 minute';$job$);
 end if;
end $maintenance$;

-- Preserve the existing auth, transitions, grading and room lock in one place.
alter function public.live_session(text,jsonb,uuid,text) rename to live_session_game;
create function public.live_session(p_action text,p_data jsonb,p_actor uuid default null,p_secret text default '')
returns jsonb language plpgsql set search_path='' as $fn$
declare
 state jsonb;
 room public.live_rooms%rowtype;
 link public.live_spectator_links%rowtype;
 user_id uuid;
 candidate uuid;
 original_player uuid;
 viewer uuid;
 owner_view boolean:=false;
 available integer:=0;
 consented boolean:=false;
 rotate boolean:=false;
 eligible boolean:=false;
 selected boolean;
 stamp timestamptz;
 clock_end timestamptz;
 enabled boolean;
begin
 -- live_session_game validates the real host or participant first, serializes this
 -- transaction on the room, and advances expired question deadlines before selection.
 state:=public.live_session_game(case when p_action in ('spectator_mode','spectator_consent','spectator_next','spectator_offer','spectator_answer') then 'state' else p_action end,
                                p_data,p_actor,p_secret);
 if p_action in ('list','report','puzzle_asset') then return state; end if;
 if p_action='create' then
  if p_data->'spectator_mode'='true'::jsonb then
   update public.live_rooms set spectator_mode=true where code=state->>'code';
  end if;
  return state;
 end if;

 select * into strict room from public.live_rooms where code=state->>'code';
 user_id:=(state->>'me')::uuid;
 stamp:=clock_timestamp();
 clock_end:=stamp+interval '12 seconds';
 enabled:=room.spectator_mode and room.phase<>'finished';

 if p_action in ('spectator_mode','spectator_next','spectator_offer') and state->>'host'<>'true' then
  raise exception 'التحكم في عرض السبورة للمعلم فقط.';
 end if;
 if p_action in ('spectator_consent','spectator_answer') and user_id is null then
  raise exception 'المشاركة من جهاز الطالب فقط.';
 end if;

 if p_action='spectator_mode' then
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean' then raise exception 'اختر نمط عرض صالحًا.'; end if;
  if room.phase<>'finished' and (p_data->>'version')::integer=room.version and (p_data->>'enabled')::boolean<>enabled then
   enabled:=(p_data->>'enabled')::boolean;
   update public.live_rooms set spectator_mode=enabled,version=version+1 where id=room.id returning version into room.version;
   state:=jsonb_set(state,'{version}',to_jsonb(room.version));
  end if;
 end if;
 if not enabled then
  if room.spectator_mode or p_action='spectator_mode' then
   delete from public.live_spectator_links where room_id=room.id;
   delete from public.live_spectator_presence where room_id=room.id;
   if room.phase='finished' then update public.live_rooms set spectator_mode=false where id=room.id; end if;
  end if;
  return state || jsonb_build_object('spectator',jsonb_build_object('enabled',false,'epoch',0,'available',0,
                                      'player',null,'consented',false,'viewer',false));
 end if;

 if p_action='spectator_consent' then
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean' then raise exception 'حدد اختيار المشاركة.'; end if;
  if (p_data->>'enabled')::boolean then
   insert into public.live_spectator_presence (room_id,player_id,ready_until) values(room.id,user_id,clock_end)
   on conflict(player_id) do update set ready_until=excluded.ready_until;
  else
   delete from public.live_spectator_presence where room_id=room.id and player_id=user_id;
  end if;
 elsif user_id is not null and p_action='state' and p_data->'sharing'='true'::jsonb then
  -- A heartbeat cannot grant consent or undo an explicit withdrawal.
  update public.live_spectator_presence set ready_until=clock_end
   where room_id=room.id and player_id=user_id and ready_until<stamp+interval '9 seconds';
 end if;
 if p_action='kick' then
  delete from public.live_spectator_presence sp using public.live_players lp
   where sp.room_id=room.id and sp.player_id=lp.id and lp.blocked;
 end if;

 delete from public.live_spectator_links where room_id=room.id and viewer_until<=stamp;
 if p_actor is not null and p_data->>'viewer_id' is not null then viewer:=(p_data->>'viewer_id')::uuid; end if;
 if viewer is not null and p_action='state' then
  insert into public.live_spectator_links (room_id,viewer_id,viewer_until) values(room.id,viewer,clock_end)
  on conflict(room_id) do update set viewer_until=excluded.viewer_until
   where public.live_spectator_links.viewer_id=excluded.viewer_id and public.live_spectator_links.viewer_until<stamp+interval '9 seconds';
 end if;
 select * into link from public.live_spectator_links where room_id=room.id;
 owner_view:=viewer is not null and viewer is not distinct from link.viewer_id;
 select count(*),coalesce(bool_or(sp.player_id=user_id),false),coalesce(bool_or(sp.player_id=link.player_id),false)
 into available,consented,eligible
 from public.live_spectator_presence sp join public.live_players lp on lp.id=sp.player_id
 where sp.room_id=room.id and sp.ready_until>stamp and not lp.blocked;

 if link.room_id is not null then
  original_player:=link.player_id;
  if room.phase='question' then
   rotate:=link.question_index is distinct from room.question_index or not eligible;
   if p_action='spectator_next' and (viewer is null or owner_view) and (p_data->>'epoch')::bigint=link.epoch then rotate:=true; end if;
   if rotate then
    select sp.player_id into candidate from public.live_spectator_presence sp join public.live_players lp on lp.id=sp.player_id
      where sp.room_id=room.id and sp.ready_until>stamp and not lp.blocked
      order by (sp.player_id is not distinct from original_player),sp.last_selected nulls first,lp.joined_at,lp.id limit 1;
    rotate:=candidate is not null or original_player is not null or link.question_index is distinct from room.question_index;
   end if;
  else
   rotate:=link.player_id is not null;
   candidate:=null;
  end if;
  if rotate then
   update public.live_spectator_links set question_index=room.question_index,player_id=candidate,
    epoch=nextval('public.live_spectator_epochs'),offer=null,answer=null,signal_until=null,
    relay_key=case when candidate is not null then encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex') end
    where room_id=room.id returning * into link;
   update public.live_spectator_presence set last_selected=stamp where room_id=room.id and player_id=candidate;
  elsif link.signal_until<=stamp then
   update public.live_spectator_links set offer=null,answer=null,signal_until=null where room_id=room.id returning * into link;
  end if;
 end if;

 selected:=user_id is not null and user_id is not distinct from link.player_id;
 if p_action in ('spectator_offer','spectator_answer') then
  if link.player_id is null or link.epoch is distinct from (p_data->>'epoch')::bigint
     or (p_action='spectator_offer' and not owner_view) or (p_action='spectator_answer' and not selected)
  then raise exception 'انتهت صلاحية اتصال العرض.'; end if;
  -- One video section; no microphone, data channel, secondary media section or arbitrary large payload.
  if octet_length(coalesce(p_data->>'sdp','')) not between 32 and 48000
     or (p_data->>'sdp') !~ E'^v=0\\r?\\n'
     or (p_data->>'sdp') !~ E'\\nm=video '
     or (p_data->>'sdp') ~ E'\\nm=(?!video )'
     or (p_data->>'sdp') ~ E'\\nm=video [^\\n]*[\\s\\S]*\\nm=video '
  then raise exception 'بيانات اتصال الفيديو غير صالحة.'; end if;
  if p_action='spectator_offer' then
   if link.offer is not null and link.offer<>p_data->>'sdp' then raise exception 'يلزم بدء اتصال عرض جديد.'; end if;
   update public.live_spectator_links set offer=p_data->>'sdp', signal_until=stamp+interval '30 seconds' where room_id=room.id returning * into link;
  else
   if link.offer is null or (link.answer is not null and link.answer<>p_data->>'sdp') then raise exception 'يلزم بدء اتصال عرض جديد.'; end if;
   update public.live_spectator_links set answer=p_data->>'sdp',signal_until=stamp+interval '30 seconds' where room_id=room.id returning * into link;
  end if;
 end if;
 return state || jsonb_build_object('spectator',jsonb_build_object('enabled',true,'epoch',coalesce(link.epoch,0),
  'player',case when p_actor is not null or selected then link.player_id end,'consented',consented,
  'available',case when p_actor is not null then available else 0 end,'viewer',owner_view,
  'offer',case when selected then link.offer end,
  'answer',case when owner_view then link.answer end,
  'relay_key',case when selected or owner_view then link.relay_key end));
end $fn$;
revoke all on function public.live_session(text,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.live_session(text,jsonb,uuid,text) to service_role;
