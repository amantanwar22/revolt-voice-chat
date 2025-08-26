require('dotenv').config();
const express = require('express');
const cors = require('cors');
const WebSocket = require('ws');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Test endpoint to verify API key works
app.get('/test-api', async (req, res) => {
    try {
        res.json({ 
            status: 'Server running', 
            apiKeySet: !!process.env.GEMINI_API_KEY 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Create Gemini connection
async function createGeminiConnection() {
    try {
        const model = genAI.getGenerativeModel({ 
            model: "gemini-1.5-flash" // Using stable model
        });
        
        const chat = model.startChat({
            history: [
                {
                    role: "user",
                    parts: [{ text: "You are a helpful assistant for Revolt Motors, an electric motorcycle company. Keep responses conversational and focused on Revolt Motors products and services. Please acknowledge this." }]
                },
                {
                    role: "model", 
                    parts: [{ text: "I understand! I'm here to help with Revolt Motors - the electric motorcycle company. I'll keep my responses conversational and focused on Revolt Motors products, services, and related topics. How can I assist you today?" }]
                }
            ],
            generationConfig: {
                maxOutputTokens: 1000,
                temperature: 0.7,
            }
        });
        
        return chat;
    } catch (error) {
        console.error('Error creating Gemini connection:', error);
        return null;
    }
}

// Create HTTP server
const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📡 API Key configured: ${!!process.env.GEMINI_API_KEY}`);
});

// WebSocket server for real-time communication
const wss = new WebSocket.Server({ server });

wss.on('connection', async (ws) => {
    console.log('👤 Client connected');
    
    // Create a Gemini chat session for this client
    const geminiChat = await createGeminiConnection();
    
    if (!geminiChat) {
        ws.send(JSON.stringify({ 
            type: 'error', 
            message: 'Failed to connect to AI service' 
        }));
        return;
    }
    
    // Send welcome message
    ws.send(JSON.stringify({ 
        type: 'ai_response', 
        message: 'Hi! I\'m here to help you with Revolt Motors. What would you like to know?' 
    }));
    
    ws.on('message', async (data) => {
        try {
            const message = JSON.parse(data.toString());
            console.log('📨 Received:', message);
            
            if (message.type === 'user_message') {
                // Send user message to Gemini
                const result = await geminiChat.sendMessage(message.text);
                const response = result.response.text();
                
                // Send AI response back to client
                ws.send(JSON.stringify({
                    type: 'ai_response',
                    message: response
                }));
                
                console.log('🤖 AI Response:', response);
            } else if (message.type === 'audio_message') {
                // For now, let's simulate speech-to-text
                // In a real implementation, you'd use Google Speech-to-Text API
                console.log('📢 Received audio message, length:', message.audio.length);
                
                // Send back a message asking user to use text for now
                ws.send(JSON.stringify({
                    type: 'audio_processed',
                    message: 'I received your audio! For now, please use the text prompt that will appear. Audio processing coming in next step!'
                }));
            }
            
        } catch (error) {
            console.error('Error processing message:', error);
            ws.send(JSON.stringify({ 
                type: 'error', 
                message: 'Sorry, something went wrong. Please try again.' 
            }));
        }
    });
    
    ws.on('close', () => {
        console.log('👋 Client disconnected');
    });
});

console.log('🎤 Revolt Voice Chat Server Starting...');