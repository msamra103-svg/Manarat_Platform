const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('js/science-lab.js','utf8');
function host(search=''){
 const handlers={},nodes={};
 for(const id of ['scienceLabFrame','labStatus','labFullscreen','labGuide','labHelp','closeLabGuide'])nodes[id]={contentWindow:{},textContent:'',addEventListener(name,fn){this[name]=fn;},setAttribute(){},showModal(){this.open=true;},close(){this.open=false;}};
 const location={origin:'https://school.example',href:'https://school.example/science-lab.html'+search,search};
 const document={getElementById:id=>nodes[id],documentElement:{},addEventListener(){}};
 vm.runInNewContext(source,{URL,URLSearchParams,location,document,window:{addEventListener:(key,fn)=>handlers[key]=fn}});
 return {nodes,send:(data,origin=location.origin,source=nodes.scienceLabFrame.contentWindow)=>handlers.message({data,origin,source})};
}
test('lab launch forwards only supported experiment settings',()=>{
 const h=host('?group=1&mission=m9&mode=guided&exp=electricity&parentOrigin=https://bad.example&url=https://bad.example&boy=0');
 const url=new URL(h.nodes.scienceLabFrame.src);
 assert.equal(url.origin,'https://school.example');assert.equal(url.pathname,'/games/virtual-lab/index.html');
 assert.equal(url.searchParams.get('group'),'1');assert.equal(url.searchParams.get('mission'),'m9');assert.equal(url.searchParams.get('boy'),'0');
 assert.equal(url.searchParams.get('mode'),'guided');assert.equal(url.searchParams.get('parentOrigin'),null);assert.equal(url.searchParams.get('url'),null);
 const bad=new URL(host('?mission=m999&mode=unknown&group=9&boy=unknown').nodes.scienceLabFrame.src);
 for(const key of ['mission','mode','group','boy'])assert.equal(bad.searchParams.has(key),false);
});
test('lab status ignores cross-origin messages and other same-origin frames',()=>{
 const h=host(),message={source:'abu-ubaida-virtual-lab',type:'school-lab-ready'};
 h.send(message,'https://bad.example');assert.equal(h.nodes.labStatus.textContent,'');
 h.send(message,'https://school.example',{});assert.equal(h.nodes.labStatus.textContent,'');
 h.send({...message,source:'other'});assert.equal(h.nodes.labStatus.textContent,'');
 h.send(message);assert.equal(h.nodes.labStatus.textContent,'المعمل جاهز');
 h.send({...message,type:'school-lab-complete',stats:{},understanding:{got:1,total:1}});assert.match(h.nodes.labStatus.textContent,/محفوظة على الجهاز/);
});
test('unsupported graphics is visible and help stays usable',async()=>{
 const h=host();h.send({source:'abu-ubaida-virtual-lab',type:'school-lab-unavailable'});
 assert.equal(h.nodes.labStatus.textContent,'تحقّق من دعم الرسوميات');
 h.nodes.labHelp.click();assert.equal(h.nodes.labGuide.open,true);h.nodes.closeLabGuide.click();assert.equal(h.nodes.labGuide.open,false);
 await h.nodes.labFullscreen.click();assert.match(h.nodes.labStatus.textContent,/غير متاح/);
});
