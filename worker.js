const H = {'Access-Control-Allow-Origin':'*','Content-Type':'application/json'};
const send = (b, s=200) => new Response(b ? JSON.stringify(b) : null, {status:s, headers:H});
const vec = {type:'array', items:{type:'number'}};
const part = {name:{type:'string'}, position:vec, size:vec, color:{type:'string'}};
const tool = (name, properties) => ({name, description:name, inputSchema:{type:'object', properties}});
const tools = [
  tool('get_scene', {}),
  tool('add_parts', {parts:{type:'array', items:{type:'object', properties:part}}}),
  tool('update_part', {id:{type:'string'}, ...part}),
  tool('delete_parts', {ids:{type:'array', items:{type:'string'}}})
];
const OPS = {add_parts:'add', update_part:'update', delete_parts:'delete'};

export default {
  fetch(req, env) {
    const [, type, key] = new URL(req.url).pathname.split('/');
    if (!env.KEY || key !== env.KEY) return send(null, 404);
    if (req.method !== 'POST') return send(null, 405);
    return env.STUDIO.get(env.STUDIO.idFromName('main')).fetch(req);
  }
};

export class Studio {
  constructor(state) { this.db = state.storage; this.parts = []; this.seen = 0; }
  async fetch(req) {
    const type = new URL(req.url).pathname.split('/')[1];
    const b = await req.json();
    let queue = await this.db.get('queue') || [];
    if (type === 'app') {
      this.seen = Date.now(); this.parts = b.parts || [];
      if (b.done?.length) {
        queue = queue.filter(c => !b.done.includes(c.seq));
        await this.db.put('queue', queue);
      }
      return send({commands: queue});
    }
    if (b.id === undefined) return send(null, 202);
    const reply = result => send({jsonrpc:'2.0', id:b.id, result});
    if (b.method === 'initialize') return reply({protocolVersion:b.params.protocolVersion, capabilities:{tools:{}}, serverInfo:{name:'dyar-studio', version:'0.1'}});
    if (b.method === 'tools/list') return reply({tools});
    if (b.method === 'tools/call') {
      const {name, arguments:args} = b.params;
      let text = JSON.stringify({appOnline: Date.now() - this.seen < 10000, parts: this.parts});
      if (OPS[name]) {
        queue.push({...args, op:OPS[name], seq: Date.now() + Math.random()});
        await this.db.put('queue', queue);
        text = 'Sent';
      }
      return reply({content:[{type:'text', text}]});
    }
    return reply({});
  }
  }
