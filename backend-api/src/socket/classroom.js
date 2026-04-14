// Socket.io Classroom - Real-time annotations
import { v4 as uuidv4 } from 'uuid';

const classrooms = new Map();

export function setupClassroomSocket(io) {
    io.on('connection', (socket) => {
        console.log(`Client connected: ${socket.id}`);

        // Join a classroom session
        socket.on('join-session', ({ sessionId, user }) => {
            socket.join(sessionId);
            
            if (!classrooms.has(sessionId)) {
                classrooms.set(sessionId, new Map());
            }
            
            classrooms.get(sessionId).set(socket.id, {
                ...user,
                socketId: socket.id
            });

            // Notify others
            socket.to(sessionId).emit('user-joined', {
                userId: user.id,
                username: user.username,
                role: user.role
            });

            // Send current participants to the new user
            const participants = Array.from(classrooms.get(sessionId).values());
            socket.emit('session-participants', participants);
        });

        // Annotation event
        socket.on('annotation', ({ sessionId, annotation }) => {
            socket.to(sessionId).emit('new-annotation', {
                ...annotation,
                userId: socket.id,
                timestamp: new Date().toISOString()
            });
        });

        // Cursor position
        socket.on('cursor-move', ({ sessionId, position }) => {
            socket.to(sessionId).emit('user-cursor', {
                socketId: socket.id,
                position
            });
        });

        // Disconnect
        socket.on('disconnect', () => {
            console.log(`Client disconnected: ${socket.id}`);
            
            // Remove from all classrooms
            classrooms.forEach((participants, sessionId) => {
                if (participants.has(socket.id)) {
                    const user = participants.get(socket.id);
                    participants.delete(socket.id);
                    
                    io.to(sessionId).emit('user-left', {
                        userId: user.id,
                        username: user.username
                    });
                }
            });
        });
    });
}
