import React, { useState, useRef, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Peer from "peerjs";
import { io } from "socket.io-client";
import "./ChatPage.scss";

// Set VITE_SERVER_URL in your Vercel environment variables
// e.g. https://your-app.railway.app
// Sa pinaka-top ng ChatPage.jsx
const SERVER_URL = import.meta.env.VITE_SERVER_URL || "https://obsidian-backend-s8eo.onrender.com";

const ChatPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const userName = location.state?.userName || "User";

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [peerName, setPeerName] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [status, setStatus] = useState("Waiting for peer…");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // For mobile menu

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const peerRef = useRef(null);
  const connRef = useRef(null);
  const socketRef = useRef(null);
  // Store peerName in a ref so event handlers always see the latest value
  const peerNameRef = useRef(null);

  useEffect(() => {
    if (!location.state?.userName) {
      navigate("/create-profile");
      return;
    }
    initConnection();
    return () => cleanup();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea upward
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [input]);

  // Close sidebar when screen is resized to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const cleanup = () => {
    connRef.current?.close();
    peerRef.current?.destroy();
    socketRef.current?.disconnect();
  };

  const addSystemMessage = (text) => {
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        type: "system",
        text,
        timestamp: new Date(),
      },
    ]);
  };

const initConnection = () => {
  // Connect to your own PeerJS server (same host as signaling server)
  const serverUrl = new URL(SERVER_URL);
  
  // Add STUN servers for better NAT traversal
  const peer = new Peer({
    host: serverUrl.hostname,
    port: serverUrl.port || (serverUrl.protocol === "https:" ? 443 : 80),
    path: "/peerjs",
    secure: serverUrl.protocol === "https:",
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun3.l.google.com:19302" },
        { urls: "stun:stun4.l.google.com:19302" }
      ]
    }
  });
  
  peerRef.current = peer;

  peer.on("open", (myPeerId) => {
    console.log("My Peer ID:", myPeerId);
    console.log("Connecting to signaling server:", SERVER_URL);
    
    // Socket.io with better connection options
    const socket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000
    });
    
    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Connected to signaling server");
      socket.emit("register", { name: userName, peerId: myPeerId });
      setStatus("Waiting for peer…");
    });

    socket.on("peer-found", ({ name, peerId }) => {
      console.log("Peer found:", name, peerId);
      peerNameRef.current = name;
      setPeerName(name);
      setStatus(`Connecting to ${name}…`);
      
      const conn = peer.connect(peerId, { 
        reliable: true,
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" }
          ]
        }
      });
      
      connRef.current = conn;
      setupConnection(conn);
    });

    socket.on("waiting", () => {
      console.log("Waiting for peer...");
      setStatus("Waiting for peer…");
    });
    
    socket.on("connect_error", (error) => {
      console.error("Socket connection error:", error);
      setStatus("Connection error. Retrying...");
    });
    
    socket.on("disconnect", () => {
      console.log("Disconnected from signaling server");
      setStatus("Disconnected. Reconnecting...");
    });
  });

  peer.on("connection", (conn) => {
    console.log("Incoming connection from:", conn.peer);
    connRef.current = conn;
    setupConnection(conn);
  });

  peer.on("error", (err) => {
    console.error("PeerJS error:", err);
    setStatus("Connection error. Please refresh.");
  });
};

  const setupConnection = (conn) => {
    conn.on("open", () => {
      conn.send({ type: "handshake", name: userName });
      setIsConnected(true);
      setStatus("P2P Connected");
    });

    conn.on("data", (data) => {
      if (data.type === "handshake") {
        peerNameRef.current = data.name;
        setPeerName(data.name);
        return;
      }

      if (data.type === "message") {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: peerNameRef.current || data.senderName,
            senderId: "peer",
            text: data.text,
            timestamp: new Date(),
          },
        ]);
        return;
      }

      if (data.type === "end") {
        setIsConnected(false);
        setIsEnded(true);
        addSystemMessage(`${peerNameRef.current || "Peer"} has left the conversation.`);
      }
    });

    conn.on("close", () => {
      if (!isEnded) {
        setIsConnected(false);
        addSystemMessage(`${peerNameRef.current || "Peer"} disconnected.`);
      }
    });
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || !connRef.current || isEnded) return;

    connRef.current.send({ type: "message", text: trimmed, senderName: userName });
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: userName,
        senderId: "self",
        text: trimmed,
        timestamp: new Date(),
      },
    ]);
    setInput("");
  };

  const handleEnd = () => {
    if (!connRef.current || isEnded) return;
    // Notify peer first
    connRef.current.send({ type: "end" });
    setIsConnected(false);
    setIsEnded(true);
    addSystemMessage("You left the conversation.");
    setTimeout(() => cleanup(), 300);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    // Shift+Enter naturally inserts newline — no extra handling needed
  };

  const formatTime = (date) =>
    date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const canSend = input.trim() && isConnected && !isEnded;

  return (
    <div className="chat-page">
      {/* Mobile menu button */}
      <button 
        className="chat-page__menu-btn" 
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        aria-label="Toggle menu"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Overlay for mobile sidebar */}
      <div 
        className={`chat-page__overlay ${isSidebarOpen ? 'visible' : ''}`} 
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`chat-page__sidebar ${isSidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="chat-page__brand">OBSIDIAN</div>

        {peerName && (
          <>
            <div className="chat-page__section-label">IN THIS CHAT</div>
            <ul className="chat-page__user-list">
              <li className="chat-page__user-item chat-page__user-item--self">
                <span className="chat-page__user-dot chat-page__user-dot--self" />
                <span className="chat-page__user-name">{userName}</span>
                <span className="chat-page__user-badge">You</span>
              </li>
              <li className={`chat-page__user-item ${isEnded ? "chat-page__user-item--gone" : ""}`}>
                <span className={`chat-page__user-dot ${isEnded ? "chat-page__user-dot--gone" : "chat-page__user-dot--peer"}`} />
                <span className="chat-page__user-name">{peerName}</span>
                {isEnded && <span className="chat-page__user-badge">Left</span>}
              </li>
            </ul>
          </>
        )}

        <div className="chat-page__connection-status">
          <span className={`chat-page__status-dot ${isConnected ? "chat-page__status-dot--live" : ""}`} />
          <span className="chat-page__status-text">
            {isEnded ? "Conversation ended" : status}
          </span>
        </div>

        <div className="chat-page__sidebar-footer">
          <div className="chat-page__footer-label">MODE</div>
          <div className="chat-page__footer-value">Peer-to-Peer · WebRTC</div>
        </div>
      </aside>

      {/* Main */}
      <main className="chat-page__main">
        <header className="chat-page__header">
          <div className="chat-page__header-left">
            <h2 className="chat-page__header-title">
              {peerName ? `Chat with ${peerName}` : "General"}
            </h2>
            <p className="chat-page__header-sub">
              {isEnded ? "Conversation ended" : isConnected ? `${peerName} is online` : status}
            </p>
          </div>
          <div className="chat-page__header-right">
            <div className="chat-page__live-pill">
              <span className={`chat-page__live-dot ${isConnected ? "chat-page__live-dot--active" : ""}`} />
              {isEnded ? "ENDED" : isConnected ? "LIVE" : "WAITING"}
            </div>
          </div>
        </header>

        {/* Messages */}
        <div className="chat-page__messages">
          {!isConnected && !isEnded && messages.length === 0 && (
            <div className="chat-page__waiting">
              <div className="chat-page__waiting-spinner" />
              <p>{status}</p>
            </div>
          )}

          {messages.map((msg, idx) => {
            // System message (centered)
            if (msg.type === "system") {
              return (
                <div key={msg.id} className="chat-page__system-msg">
                  <span>{msg.text}</span>
                </div>
              );
            }

            const isSelf = msg.senderId === "self";
            const showMeta = idx === 0 || messages[idx - 1].senderId !== msg.senderId || messages[idx - 1].type === "system";

            return (
              <div
                key={msg.id}
                className={`chat-page__message ${isSelf ? "chat-page__message--self" : "chat-page__message--peer"}`}
              >
                {!isSelf && showMeta && (
                  <div className="chat-page__avatar">{msg.sender.charAt(0).toUpperCase()}</div>
                )}
                <div className="chat-page__bubble-wrap">
                  {showMeta && (
                    <div className="chat-page__sender-name">
                      {isSelf ? "You" : msg.sender}
                      <span className="chat-page__timestamp">{formatTime(msg.timestamp)}</span>
                    </div>
                  )}
                  <div className="chat-page__bubble">{msg.text}</div>
                </div>
                {isSelf && showMeta && (
                  <div className="chat-page__avatar chat-page__avatar--self">
                    {userName.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input bar */}
        <div className={`chat-page__input-bar ${isEnded ? "chat-page__input-bar--ended" : ""}`}>
          {isEnded ? (
            <div className="chat-page__ended-bar">
              Conversation has ended.
              <button className="chat-page__new-chat-btn" onClick={() => navigate("/create-profile")}>
                Start New Chat
              </button>
            </div>
          ) : (
            <div className={`chat-page__input-shell ${!isConnected ? "chat-page__input-shell--disabled" : ""}`}>
              <textarea
                ref={inputRef}
                className="chat-page__input"
                placeholder={isConnected ? "Type a message…" : "Waiting for connection…"}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={!isConnected}
              />
              <div className="chat-page__input-actions">
                <span className="chat-page__input-hint">
                  Enter to send &nbsp;·&nbsp; Shift+Enter for new line
                </span>
                <div className="chat-page__btn-row">
                  <span className={`chat-page__char-count ${input.length > 0 ? "chat-page__char-count--active" : ""}`}>
                    {input.length}
                  </span>
                  <button
                    className="chat-page__end-btn"
                    onClick={handleEnd}
                    disabled={!isConnected}
                    title="End conversation"
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                    End
                  </button>
                  <button
                    className={`chat-page__send-btn ${canSend ? "chat-page__send-btn--active" : ""}`}
                    onClick={handleSend}
                    disabled={!canSend}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                    Send
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default ChatPage;