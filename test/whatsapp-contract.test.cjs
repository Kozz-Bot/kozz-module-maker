const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const { ask } = require('../dist/Message/RoutineCreation/AskResource/AskResourceApi');
const { createReply } = require('../dist/Message/RoutineCreation/reply');
const { addSelfDeleteToMessages } = require('../dist/Message/RoutineCreation/DeleteMessage');

test('resource errors pass through real boundary and module helpers without confusing absent data', async () => {
 const handler = new EventEmitter(), socket = new EventEmitter();
 socket.connect = () => socket;
 socket.emit = (name, payload) => {
  if(name==='reply_resource') return EventEmitter.prototype.emit.call(handler,`reply_resource/${payload.request.id}`,payload);
  return EventEmitter.prototype.emit.call(socket,name,payload);
 };
 handler.emit = (name,payload) => name==='ask_resource' ? socket.emit(name,payload) : EventEmitter.prototype.emit.call(handler,name,payload);
 const load=Module._load; let boundary;
 try {
  Module._load=function(name,parent,...args){
   if(name==='socket.io-client' && parent?.filename.includes('/kozz-boundary-maker/')) return {io:()=>socket};
   return load.call(this,name,parent,...args);
  };
  delete require.cache[require.resolve('../../kozz-boundary-maker/dist')];
  const createBoundary=require('../../kozz-boundary-maker/dist').default;
  boundary=createBoundary({url:'unused',name:'test',chatPlatform:'Baileys'});
 } finally {Module._load=load;delete require.cache[require.resolve('../../kozz-boundary-maker/dist')];}
 boundary.onAskResource('empty',()=>undefined);
 boundary.onAskResource('failure',()=>({__kozzResourceError:{code:'TIMEOUT',message:'Result uncertain',uncertain:true,operationId:'same-id'}}));
 const request=resource=>ask(handler,{requester:{id:'test',type:'Handler'},responder:{id:'test',type:'Boundary'},request:{resource,data:{}},timestamp:Date.now()});
 const empty=await request('empty');assert.equal(empty.response,undefined);assert.equal(empty.error,undefined);
 await assert.rejects(request('failure'),e=>e.code==='TIMEOUT'&&e.uncertain&&e.operationId==='same-id');
 await assert.rejects(request('unknown'),e=>e.code==='RESOURCE_NOT_FOUND'&&!e.uncertain);
});

test('list, voice and edit helpers carry typed WhatsApp options to the boundary',()=>{
 const sent=[], socket={emit:(...args)=>sent.push(args)};
 const message={id:'message',boundaryId:'boundary',boundaryName:'kozz-zapo',from:'200@lid',to:'100@g.us',contact:{},platform:'Baileys'};
 const reply=createReply(socket,message);
 reply.withList('Choose',{buttonLabel:'Open',sections:[{title:'Menu',rows:[{id:'one',label:'First',command:'!help'}]}]});
 reply.withVoice({data:'YQ==',mimeType:'audio/mpeg',transportType:'b64'});
 addSelfDeleteToMessages(socket,message).edit('edited');
 assert.equal(sent[0][1].interactive.type,'list');assert.equal(sent[0][1].interactive.allowedContactId,'200@lid');
 assert.equal(sent[1][1].media.asVoiceNote,true);assert.equal(sent[1][1].quoteId,'message');
 assert.deepEqual(sent[2],['edit_message',{messageId:'message',boundaryId:'boundary',newContent:{body:'edited'}}]);
});
