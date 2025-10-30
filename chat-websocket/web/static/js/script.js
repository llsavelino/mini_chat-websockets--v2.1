class ChatApp {
    constructor() {
        this.ws = null;
        this.username = '';
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
        
        this.initializeElements();
        this.bindEvents();
        this.updateUI();
    }

    initializeElements() {
        // Input elements
        this.usernameInput = document.getElementById('usernameInput');
        this.messageInput = document.getElementById('messageInput');
        
        // Button elements
        this.joinBtn = document.getElementById('joinBtn');
        this.sendBtn = document.getElementById('sendBtn');
        this.disconnectBtn = document.getElementById('disconnectBtn');
        
        // Container elements
        this.messagesContainer = document.getElementById('messagesContainer');
        this.userInputSection = document.getElementById('userInputSection');
        this.messageInputSection = document.getElementById('messageInputSection');
        this.connectionStatus = document.getElementById('connectionStatus');
        this.usersCount = document.getElementById('usersCount');
        this.notificationContainer = document.getElementById('notificationContainer');
    }

    bindEvents() {
        // Join button
        this.joinBtn.addEventListener('click', () => this.joinChat());
        
        // Send button
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        
        // Disconnect button
        this.disconnectBtn.addEventListener('click', () => this.disconnect());
        
        // Enter key handlers
        this.usernameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinChat();
        });
        
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendMessage();
        });

        // Window events
        window.addEventListener('beforeunload', () => {
            if (this.ws) {
                this.ws.close();
            }
        });

        // Focus management
        this.usernameInput.focus();
    }

    joinChat() {
        const username = this.usernameInput.value.trim();
        
        if (!username) {
            this.showNotification('Por favor, digite um nome de usuário', 'warning');
            this.usernameInput.focus();
            return;
        }

        if (username.length < 2) {
            this.showNotification('O nome deve ter pelo menos 2 caracteres', 'warning');
            this.usernameInput.focus();
            return;
        }

        this.username = username;
        this.connect();
    }

    connect() {
        try {
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}/ws`;
            
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => this.onOpen();
            this.ws.onmessage = (event) => this.onMessage(event);
            this.ws.onclose = (event) => this.onClose(event);
            this.ws.onerror = (error) => this.onError(error);
            
        } catch (error) {
            this.showNotification('Erro ao conectar com o servidor', 'error');
            console.error('Connection error:', error);
        }
    }

    onOpen() {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.updateConnectionStatus(true);
        this.showNotification(`Conectado como ${this.username}`, 'success');
        
        // Switch to message input
        this.userInputSection.style.display = 'none';
        this.messageInputSection.style.display = 'block';
        this.messageInput.focus();
        
        // Clear welcome message
        this.messagesContainer.innerHTML = '';
        
        // Send join message
        this.sendSystemMessage(`${this.username} entrou no chat`);
    }

    onMessage(event) {
        try {
            const data = JSON.parse(event.data);
            if (data.type === "user_count") {
                this.updateUsersCount(data.content);
            } else {
                this.displayMessage(data);
            }
        } catch (error) {
            console.error("Error parsing message:", error);
        }
    }

    onClose(event) {
        this.isConnected = false;
        this.updateConnectionStatus(false);
        
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.showNotification(`Conexão perdida. Tentando reconectar... (${this.reconnectAttempts + 1}/${this.maxReconnectAttempts})`, 'warning');
            this.attemptReconnect();
        } else if (event.code === 1000) {
            this.showNotification('Desconectado do chat', 'success');
            this.resetToJoinState();
        } else {
            this.showNotification('Falha ao reconectar. Tente novamente.', 'error');
            this.resetToJoinState();
        }
    }

    onError(error) {
        console.error('WebSocket error:', error);
        this.showNotification('Erro de conexão', 'error');
    }

    attemptReconnect() {
        this.reconnectAttempts++;
        setTimeout(() => {
            if (this.reconnectAttempts <= this.maxReconnectAttempts) {
                this.connect();
            }
        }, this.reconnectDelay * this.reconnectAttempts);
    }

    sendMessage() {
        const content = this.messageInput.value.trim();
        
        if (!content) {
            this.messageInput.focus();
            return;
        }

        if (!this.isConnected) {
            this.showNotification('Não conectado ao servidor', 'error');
            return;
        }

        const message = {
            user: this.username,
            content: content,
            timestamp: new Date().toISOString()
        };

        try {
            this.ws.send(JSON.stringify(message));
            this.messageInput.value = '';
            this.messageInput.focus();
        } catch (error) {
            this.showNotification('Erro ao enviar mensagem', 'error');
            console.error('Send error:', error);
        }
    }

    sendSystemMessage(content) {
        const message = {
            user: 'Sistema',
            content: content,
            timestamp: new Date().toISOString()
        };

        try {
            this.ws.send(JSON.stringify(message));
        } catch (error) {
            console.error('System message error:', error);
        }
    }

    displayMessage(message) {
        const messageElement = document.createElement('div');
        messageElement.className = `message ${message.user === this.username ? 'own' : ''}`;
        
        const timestamp = new Date(message.timestamp);
        const timeString = timestamp.toLocaleTimeString('pt-BR', { 
            hour: '2-digit', 
            minute: '2-digit' 
        });

        messageElement.innerHTML = `
            <div class="message-header">
                <span class="message-user">${this.escapeHtml(message.user)}</span>
                <span class="message-time">${timeString}</span>
            </div>
            <div class="message-content">${this.escapeHtml(message.content)}</div>
        `;

        this.messagesContainer.appendChild(messageElement);
        this.scrollToBottom();
    }

    disconnect() {
        if (this.ws) {
            this.sendSystemMessage(`${this.username} saiu do chat`);
            this.ws.close(1000, 'User disconnected');
        }
    }

    resetToJoinState() {
        this.username = '';
        this.userInputSection.style.display = 'block';
        this.messageInputSection.style.display = 'none';
        this.usernameInput.value = '';
        this.messageInput.value = '';
        this.usernameInput.focus();
        
        // Show welcome message
        this.messagesContainer.innerHTML = `
            <div class="welcome-message">
                <i class="fas fa-rocket"></i>
                <h2>Bem-vindo ao Chat!</h2>
                <p>Digite seu nome e comece a conversar</p>
            </div>
        `;
    }

    updateConnectionStatus(connected) {
        const statusIndicator = this.connectionStatus.querySelector('.status-indicator');
        const statusText = this.connectionStatus.querySelector('span');
        
        if (connected) {
            statusIndicator.className = 'status-indicator connected';
            statusText.textContent = 'Conectado';
        } else {
            statusIndicator.className = 'status-indicator disconnected';
            statusText.textContent = 'Desconectado';
        }
    }

    updateUsersCount(count) {
        this.usersCount.querySelector("span").textContent = `${count} usuários`;
    }

    updateUI() {
        // Initial UI state
        this.updateConnectionStatus(false);
        this.updateUsersCount(0); // Initialize user count to 0
    }

    scrollToBottom() {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        this.notificationContainer.appendChild(notification);
        
        // Auto remove after 5 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);
        
        // Remove on click
        notification.addEventListener('click', () => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the chat application when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new ChatApp();
});
