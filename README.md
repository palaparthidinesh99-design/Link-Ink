<div align="center">
  <h1>✨ Link-Ink</h1>
  <p><strong>A Real-Time, Magical Collaborative Editing Experience</strong></p>
  <p><strong><a href="https://link-ink-buy0.onrender.com" target="_blank">🟢 Live Demo: link-ink-buy0.onrender.com</a></strong></p>

  ![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
  ![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
  ![Express](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
  ![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)
  ![Socket.io](https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
</div>

<br />

**Link-Ink** is a highly-polished, real-time collaborative document editor built on the MERN stack and Socket.io. Designed with a gorgeous "Paper & Ink" aesthetic that seamlessly adapts to a dark, starlit editor environment, it provides an intuitive, distraction-free space for teams to write, share, and collaborate securely.

---

## 🌟 Key Features

- **Real-Time Collaboration**: Powered by Socket.io and Quill.js Deltas, changes are synced instantly across all connected clients without sending the entire document over the wire.
- **Robust Access Control**: 
  - Share rooms securely using a unique 6-character room code.
  - Granular permissions: Owners can grant **Read-Write** or **Read-Only** access.
  - Approval Workflow: New users request access, and owners must explicitly approve or deny them from their dashboard.
- **Historical Snapshots**: Owners can capture named versions of the document at any time and instantly restore them if a mistake is made.
- **Live Presence**: See exactly who is currently online and viewing the document.
- **Secure Authentication**: JWT-based authentication with bcrypt-hashed passwords. Security is enforced at both the REST API level and the persistent WebSocket connection level.
- **Beautiful UI/UX**: Custom-built design system featuring micro-animations, glassmorphism, dynamic dusk/star backgrounds, and highly polished custom modals for a premium feel.

---

## 🚀 Getting Started

Follow these steps to run the project locally.

### 1. Backend Setup
```bash
cd server
npm install

# Setup your environment variables
cp .env.example .env
```
*Edit `.env` to include your MongoDB connection string (`MONGO_URI`) and a `JWT_SECRET`.*

```bash
npm run dev
```
*The server will start on `http://localhost:5001`.*

### 2. Frontend Setup
```bash
cd client
npm install
npm run dev
```
*The React app will launch on `http://localhost:5173`.*

---

## 🏗️ Architecture & Technical Decisions

If you're exploring this codebase, here are a few key design choices:

- **Delta-Based Syncing**: Instead of brute-force syncing the entire HTML document on every keystroke (which ruins cursors and wastes bandwidth), the app utilizes Quill.js Deltas to only transmit the specific characters that changed.
- **Dual-Layered Security**: Express REST routes are protected via standard `Authorization` headers. However, since WebSockets bypass Express, we use a custom `io.use()` middleware to authenticate the socket upon connection. Furthermore, authorization is checked on *every single edit event*, ensuring access can be revoked mid-session.
- **Separation of Pending vs. Accepted Users**: Storing `pendingRequests` and `collaborators` in distinct arrays in MongoDB completely eliminates the risk of accidentally granting access to a user whose status was mismanaged in a single list.
- **In-Memory Presence**: Live user presence (who is currently viewing a document) is stored in a temporary Node `Map` rather than written to MongoDB. This prevents unnecessary database thrashing for high-frequency, ephemeral data. 

---

<div align="center">
  <p>Built with ❤️ using the MERN stack.</p>
</div>
