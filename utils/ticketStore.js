const fs   = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'tickets.json');

function load() {
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({ count: 0, tickets: {} }));
  return JSON.parse(fs.readFileSync(FILE));
}
function save(data) { fs.writeFileSync(FILE, JSON.stringify(data, null, 2)); }

function nextTicketNumber() { const d = load(); d.count++; save(d); return d.count; }
function saveTicket(id, t)  { const d = load(); d.tickets[id] = t; save(d); }
function getTicket(id)       { return load().tickets[id] || null; }
function deleteTicket(id)    { const d = load(); delete d.tickets[id]; save(d); }
function getAllTickets()      { return load().tickets; }

module.exports = { nextTicketNumber, saveTicket, getTicket, deleteTicket, getAllTickets };
