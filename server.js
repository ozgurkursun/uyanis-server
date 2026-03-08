const WebSocket = require("ws");
const http = require("http");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("UYANIS SERVER AKTIF");
});

const wss = new WebSocket.Server({ server });

let config = null; // { password }
let messages = []; // son 500 mesaj
const clients = new Map(); // ws -> { name }

function broadcast(data, excludeWs = null) {
  const str = JSON.stringify(data);
  wss.clients.forEach((ws) => {
    if (ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      ws.send(str);
    }
  });
}

function broadcastAll(data) {
  const str = JSON.stringify(data);
  wss.clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(str);
  });
}

function getOnlineUsers() {
  return Array.from(clients.values()).map((c) => c.name).filter(Boolean);
}

wss.on("connection", (ws) => {
  clients.set(ws, { name: null });

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      // Şifre kurulumu (ilk kez)
      case "SETUP": {
        if (config) {
          ws.send(JSON.stringify({ type: "ERROR", text: "Şifre zaten belirlenmiş." }));
          return;
        }
        if (!msg.password || msg.password.length < 4) {
          ws.send(JSON.stringify({ type: "ERROR", text: "Şifre en az 4 karakter olmalı." }));
          return;
        }
        config = { password: msg.password };
        ws.send(JSON.stringify({ type: "SETUP_OK" }));
        break;
      }

      // Şifre kontrolü - giriş
      case "LOGIN": {
        if (!config) {
          ws.send(JSON.stringify({ type: "NEED_SETUP" }));
          return;
        }
        if (msg.password !== config.password) {
          ws.send(JSON.stringify({ type: "LOGIN_FAIL", text: "Yanlış şifre!" }));
          return;
        }
        // Rastgele kod isim ata
        const codenames = ["Kartal","Aslan","Bozkurt","Yıldız","Şahin","Demir","Avcı","Gölge","Fırtına","Çelik","Ateş","Kaya"];
        const name = codenames[Math.floor(Math.random() * codenames.length)] + "_" + Math.floor(Math.random() * 900 + 100);
        clients.set(ws, { name });

        ws.send(JSON.stringify({ type: "LOGIN_OK", name, messages }));
        broadcastAll({ type: "ONLINE", users: getOnlineUsers() });
        break;
      }

      // Mesaj gönder
      case "MESSAGE": {
        const client = clients.get(ws);
        if (!client?.name) return;
        const newMsg = {
          id: Date.now() + Math.random().toString(36).slice(2),
          sender: client.name,
          text: msg.text,
          ts: Date.now(),
        };
        messages.push(newMsg);
        if (messages.length > 500) messages = messages.slice(-500);
        broadcastAll({ type: "NEW_MESSAGE", message: newMsg });
        break;
      }

      // Sohbeti temizle (admin)
      case "CLEAR_CHAT": {
        if (!config || msg.password !== config.password) return;
        messages = [];
        broadcastAll({ type: "CHAT_CLEARED" });
        break;
      }

      // Şifreyi sıfırla (admin)
      case "RESET": {
        if (!config || msg.password !== config.password) return;
        config = null;
        messages = [];
        broadcastAll({ type: "RESET_DONE" });
        break;
      }

      // Sunucu durumu kontrol
      case "PING": {
        ws.send(JSON.stringify({ type: "PONG", hasConfig: !!config }));
        break;
      }
    }
  });

  ws.on("close", () => {
    clients.delete(ws);
    broadcastAll({ type: "ONLINE", users: getOnlineUsers() });
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`UYANIS WebSocket sunucusu port ${PORT} üzerinde çalışıyor`);
});
