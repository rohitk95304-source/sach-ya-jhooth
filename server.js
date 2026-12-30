const http = require('http'), fs = require('fs');
const { WebSocketServer } = require('ws');
const server = http.createServer((q, r) => {
  r.setHeader('Content-Type', 'text/html; charset=utf-8');
  r.end(fs.readFileSync('index.html'));
});
const wss = new WebSocketServer({ server });
const rooms = {};

function send(room) {
  room.players.forEach((p, i) => {
    p.ws.send(JSON.stringify({
      me: i, hand: p.hand, turn: room.turn, rank: room.rank,
      pile: room.pile.length, started: room.started,
      msg: room.msg, winner: room.winner,
      last: room.last ? room.last.by : -1,
      players: room.players.map(x => ({ name: x.name, n: x.hand.length }))
    }));
  });
}

function start(room) {
  const deck = [];
  for (let r = 1; r <= 13; r++) for (let k = 0; k < 4; k++) deck.push(r);
  deck.sort(() => Math.random() - 0.5);
  room.players.forEach(p => p.hand = []);
  deck.forEach((c, i) => room.players[i % room.players.length].hand.push(c));
  room.players.forEach(p => p.hand.sort((a, b) => a - b));
  Object.assign(room, { started: true, turn: 0, rank: 1, pile: [], last: null, winner: null, msg: 'खेल शुरू!' });
}

wss.on('connection', ws => {
  let room = null, me = null;
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.type === 'join') {
      room = rooms[m.room] = rooms[m.room] || { players: [], started: false, pile: [], msg: '', rank: 1, turn: 0, last: null };
      if (room.started || room.players.length >= 8) return;
      me = { ws, name: m.name, hand: [] };
      room.players.push(me);
      room.msg = m.name + ' जुड़ गया';
    } else if (!room) return;
    else if (m.type === 'start' && room.players.length >= 2) start(room);
    else if (m.type === 'play' && room.started && !room.winner) {
      const idx = room.players.indexOf(me);
      if (idx !== room.turn) return;
      if (room.last && room.players[room.last.by].hand.length === 0) {
        room.winner = room.players[room.last.by].name; return send(room);
      }
      const pick = [...new Set(m.cards)].slice(0, 3).filter(i => i >= 0 && i < me.hand.length);
      if (!pick.length) return;
      const cards = pick.map(i => me.hand[i]);
      me.hand = me.hand.filter((_, i) => !pick.includes(i));
      room.pile.push(...cards);
      room.last = { by: idx, cards, rank: room.rank };
      room.msg = me.name + ' ने ' + cards.length + ' कार्ड रखे: सब ' + room.rank + ' हैं';
      room.turn = (idx + 1) % room.players.length;
      room.rank = room.rank % 13 + 1;
    } else if (m.type === 'call' && room.last && !room.winner) {
      const idx = room.players.indexOf(me);
      if (idx === room.last.by) return;
      const liar = room.last.cards.some(c => c !== room.last.rank);
      const liarP = room.players[room.last.by];
      const loser = liar ? liarP : me;
      if (!liar && liarP.hand.length === 0) room.winner = liarP.name;
      loser.hand.push(...room.pile);
      loser.hand.sort((a, b) => a - b);
      room.msg = liar ? liarP.name + ' झूठा निकला!' : me.name + ' गलत निकला!';
      room.pile = []; room.last = null; room.turn = idx;
    }
    send(room);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('चालू है'));
