// Socket.io Classroom - Real-time annotations + analysis sharing
import { v4 as uuidv4 } from 'uuid';

const classrooms = new Map();
// Cache the latest shared analysis per session so late-joining students receive it
const sessionAnalyses = new Map();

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
                fullName: user.fullName || null,
                role: user.role,
                socketId: socket.id,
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

        // Professor shares analysis with all students in the session
        socket.on('share-analysis', ({ sessionId, analysis }) => {
            sessionAnalyses.set(sessionId, analysis);
            socket.to(sessionId).emit('analysis-shared', analysis);
        });

        // Student requests sync (joined after professor already shared)
        socket.on('request-sync', ({ sessionId }) => {
            const cached = sessionAnalyses.get(sessionId);
            if (cached) {
                socket.emit('analysis-shared', cached);
            }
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

                    // Clean up analysis cache when last participant leaves
                    if (participants.size === 0) {
                        sessionAnalyses.delete(sessionId);
                    }
                }
            });
        });
    });
}
