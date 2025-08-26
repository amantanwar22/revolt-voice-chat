class VoiceChat {
    constructor() {
        this.ws = null;
        this.isRecording = false;
        this.recognition = null;
        this.currentSpeech = null;
        this.isSpeaking = false;
        
        this.initElements();
        this.connectWebSocket();
    }
    
    initElements() {
        this.statusEl = document.getElementById('status');
        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.messagesEl = document.getElementById('messages');
        
        this.startBtn.addEventListener('click', () => this.startRecording());
        this.stopBtn.addEventListener('click', () => this.stopRecording());
    }
    
    connectWebSocket() {
        this.ws = new WebSocket(`ws://localhost:3000`);
        
        this.ws.onopen = () => {
            this.updateStatus('Connected - Ready to chat!', 'connected');
            this.startBtn.disabled = false;
        };
        
        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                
                if (data.type === 'ai_response') {
                    this.addMessage(data.message, 'bot');
                    
                    // Add text-to-speech for AI responses
                    this.speakText(data.message);
                    
                    this.updateStatus('🔊 AI is speaking... (Click Start to interrupt)', 'speaking');
                } else if (data.type === 'error') {
                    this.addMessage(data.message, 'error');
                    this.updateStatus('Error occurred', 'error');
                }
                
            } catch (error) {
                console.error('Error parsing message:', error);
            }
        };
        
        this.ws.onclose = () => {
            this.updateStatus('Disconnected', 'disconnected');
            this.startBtn.disabled = true;
        };
        
        this.ws.onerror = (error) => {
            this.updateStatus('Connection Error', 'error');
            console.error('WebSocket error:', error);
        };
    }
    
    updateStatus(message, className = '') {
        this.statusEl.textContent = message;
        this.statusEl.className = `status ${className}`;
    }
    
    async startRecording() {
        try {
            // Interrupt any current AI speech
            this.stopSpeaking();
            
            // Check if browser supports speech recognition
            if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
                throw new Error('Speech recognition not supported');
            }
            
            // Create speech recognition instance
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.lang = 'en-US';
            
            this.recognition.onstart = () => {
                this.updateStatus('🎤 Listening... Speak now!', 'recording');
                this.startBtn.disabled = true;
                this.stopBtn.disabled = false;
                this.isRecording = true;
            };
            
            this.recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                console.log('Speech recognized:', transcript);
                
                // Add user message to chat
                this.addMessage(transcript, 'user');
                
                // Send to server
                if (this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'user_message',
                        text: transcript
                    }));
                    
                    this.updateStatus('Getting AI response...', 'recording');
                }
            };
            
            this.recognition.onerror = (event) => {
                console.error('Speech recognition error:', event.error);
                let errorMessage = 'Speech recognition failed. ';
                
                switch(event.error) {
                    case 'no-speech':
                        errorMessage += 'No speech detected. Please try again.';
                        break;
                    case 'not-allowed':
                        errorMessage += 'Microphone access denied.';
                        break;
                    case 'network':
                        errorMessage += 'Network error occurred.';
                        break;
                    default:
                        errorMessage += 'Please try again.';
                }
                
                this.updateStatus(errorMessage, 'error');
                this.resetRecording();
            };
            
            this.recognition.onend = () => {
                this.isRecording = false;
                this.startBtn.disabled = false;
                this.stopBtn.disabled = true;
            };
            
            // Start speech recognition
            this.recognition.start();
            
        } catch (error) {
            console.error('Error starting speech recognition:', error);
            this.updateStatus('Speech recognition not supported in this browser. Please use Chrome or Edge.', 'error');
        }
    }
    
    stopRecording() {
        if (this.isRecording && this.recognition) {
            this.recognition.stop();
            this.isRecording = false;
        }
        this.resetRecording();
    }
    
    resetRecording() {
        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        this.isRecording = false;
        
        if (this.recognition) {
            this.recognition = null;
        }
        
        // Only update status if not already showing an error
        if (!this.statusEl.classList.contains('error')) {
            this.updateStatus('Connected - Ready to chat!', 'connected');
        }
    }
    
    // Text-to-speech functionality
    speakText(text) {
        // Stop any current speech
        if (this.currentSpeech) {
            speechSynthesis.cancel();
        }
        
        // Create new speech synthesis utterance
        this.currentSpeech = new SpeechSynthesisUtterance(text);
        
        // Configure voice settings
        this.currentSpeech.rate = 1.0;
        this.currentSpeech.pitch = 1.0;
        this.currentSpeech.volume = 0.8;
        
        // Try to use a natural voice
        const voices = speechSynthesis.getVoices();
        const preferredVoice = voices.find(voice => 
            voice.name.includes('Google') || 
            voice.name.includes('Daniel') || 
            voice.name.includes('Samantha')
        );
        if (preferredVoice) {
            this.currentSpeech.voice = preferredVoice;
        }
        
        // Handle speech events
        this.currentSpeech.onstart = () => {
            this.isSpeaking = true;
            this.updateStatus('🔊 AI is speaking... (Click Start to interrupt)', 'speaking');
        };
        
        this.currentSpeech.onend = () => {
            this.isSpeaking = false;
            this.currentSpeech = null;
            this.updateStatus('Connected - Ready to chat!', 'connected');
        };
        
        this.currentSpeech.onerror = (event) => {
            console.error('Speech synthesis error:', event);
            this.isSpeaking = false;
            this.currentSpeech = null;
            this.updateStatus('Connected - Ready to chat!', 'connected');
        };
        
        // Start speaking
        speechSynthesis.speak(this.currentSpeech);
    }
    
    // Stop current speech (for interruptions)
    stopSpeaking() {
        if (this.currentSpeech && this.isSpeaking) {
            speechSynthesis.cancel();
            this.isSpeaking = false;
            this.currentSpeech = null;
            console.log('Speech interrupted by user');
        }
    }
    
    // Add message to chat interface
    addMessage(message, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}`;
        messageDiv.textContent = message;
        this.messagesEl.appendChild(messageDiv);
        this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    new VoiceChat();
});