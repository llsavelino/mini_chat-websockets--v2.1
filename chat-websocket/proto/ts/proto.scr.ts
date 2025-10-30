interface ChatMessage {
    user: string;
    content: string;
    timestamp: string;
}

interface SystemMessage {
    type: string;
    content: any;
    timestamp: string;
}

type WebSocketMessage = ChatMessage | SystemMessage;

class ChatApp {
    private ws: WebSocket | null = null;
    private username: string = "";
    private isConnected: boolean = false;
    private reconnectAttempts: number = 0;
    private readonly maxReconnectAttempts: number = 5;
    private readonly reconnectDelay: number = 1000;

    // HTML Elements
    private usernameInput!: HTMLInputElement;
    private messageInput!: HTMLInputElement;
    private joinBtn!: HTMLButtonElement;
    private sendBtn!: HTMLButtonElement;
    private disconnectBtn!: HTMLButtonElement;
    private messagesContainer!: HTMLElement;
    private userInputSection!: HTMLElement;
    private messageInputSection!: HTMLElement;
    private connectionStatus!: HTMLElement;
    private usersCount!: HTMLElement;
    private notificationContainer!: HTMLElement;

    constructor() {
        this.initializeElements();
        this.bindEvents();
        this.updateUI();
    }

    private initializeElements(): void {
        const getElement = <T extends HTMLElement>(id: string): T => {
            const element = document.getElementById(id);
            if (!element) {
                throw new Error(`Element with ID '${id}' not found.`);
            }
            return element as T;
        };

        this.usernameInput = getElement<HTMLInputElement>('usernameInput');
        this.messageInput = getElement<HTMLInputElement>('messageInput');
        this.joinBtn = getElement<HTMLButtonElement>('joinBtn');
        this.sendBtn = getElement<HTMLButtonElement>('sendBtn');
        this.disconnectBtn = getElement<HTMLButtonElement>('disconnectBtn');
        this.messagesContainer = getElement<HTMLElement>('messagesContainer');
        this.userInputSection = getElement<HTMLElement>('userInputSection');
        this.messageInputSection = getElement<HTMLElement>('messageInputSection');
        this.connectionStatus = getElement<HTMLElement>('connectionStatus');
        this.usersCount = getElement<HTMLElement>('usersCount');
        this.notificationContainer = getElement<HTMLElement>('notificationContainer');
    }

    private bindEvents(): void {
        this.joinBtn.addEventListener('click', () => this.joinChat());
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.disconnectBtn.addEventListener('click', () => this.disconnect());

        this.usernameInput.addEventListener('keypress', (e: KeyboardEvent) => {
            if (e.key === 'Enter') this.joinChat();
        });
        this.messageInput.addEventListener('keypress', (e: KeyboardEvent) => {
            if (e.key === 'Enter') this.sendMessage();
        });

        window.addEventListener('beforeunload', () => {
            if (this.ws) {
                this.ws.close();
            }
        });

        this.usernameInput.focus();
    }

    private joinChat(): void {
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

    private connect(): void {
        try {
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${protocol}//${window.location.host}/ws`;

            this.ws = new WebSocket(wsUrl);

            this.ws.onopen = () => this.onOpen();
            this.ws.onmessage = (event: MessageEvent) => this.onMessage(event);
            this.ws.onclose = (event: CloseEvent) => this.onClose(event);
            this.ws.onerror = (error: Event) => this.onError(error);

        } catch (error) {
            this.showNotification('Erro ao conectar com o servidor', 'error');
            console.error('Connection error:', error);
        }
    }

    private onOpen(): void {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.updateConnectionStatus(true);
        this.showNotification(`Conectado como ${this.username}`, 'success');

        this.userInputSection.style.display = 'none';
        this.messageInputSection.style.display = 'block';
        this.messageInput.focus();

        this.messagesContainer.innerHTML = '';

        this.sendSystemMessage(`${this.username} entrou no chat`);
    }

    private onMessage(event: MessageEvent): void {
        try {
            const data: WebSocketMessage = JSON.parse(event.data);
            if ((data as SystemMessage).type === "user_count") {
                this.updateUsersCount((data as SystemMessage).content as number);
            } else {
                this.displayMessage(data as ChatMessage);
            }
        } catch (error) {
            console.error('Error parsing message:', error);
        }
    }

    private onClose(event: CloseEvent): void {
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

    private onError(error: Event): void {
        console.error('WebSocket error:', error);
        this.showNotification('Erro de conexão', 'error');
    }

    private attemptReconnect(): void {
        this.reconnectAttempts++;
        setTimeout(() => {
            if (this.reconnectAttempts <= this.maxReconnectAttempts) {
                this.connect();
            }
        }, this.reconnectDelay * this.reconnectAttempts);
    }

    private sendMessage(): void {
        const content = this.messageInput.value.trim();

        if (!content) {
            this.messageInput.focus();
            return;
        }

        if (!this.isConnected || !this.ws) {
            this.showNotification('Não conectado ao servidor', 'error');
            return;
        }

        const message: ChatMessage = {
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

    private sendSystemMessage(content: string): void {
        if (!this.ws) return;

        const message: ChatMessage = {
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

    private displayMessage(message: ChatMessage): void {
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

    private disconnect(): void {
        if (this.ws) {
            this.sendSystemMessage(`${this.username} saiu do chat`);
            this.ws.close(1000, 'User disconnected');
        }
    }

    private resetToJoinState(): void {
        this.username = '';
        this.userInputSection.style.display = 'block';
        this.messageInputSection.style.display = 'none';
        this.usernameInput.value = '';
        this.messageInput.value = '';
        this.usernameInput.focus();

        this.messagesContainer.innerHTML = `
            <div class="welcome-message">
                <i class="fas fa-rocket"></i>
                <h2>Bem-vindo ao Chat!</h2>
                <p>Digite seu nome e comece a conversar</p>
            </div>
        `;
    }

    private updateConnectionStatus(connected: boolean): void {
        const statusIndicator = this.connectionStatus.querySelector('.status-indicator');
        const statusText = this.connectionStatus.querySelector('span');

        if (statusIndicator && statusText) {
            if (connected) {
                statusIndicator.className = 'status-indicator connected';
                statusText.textContent = 'Conectado';
            } else {
                statusIndicator.className = 'status-indicator disconnected';
                statusText.textContent = 'Desconectado';
            }
        }
    }

    private updateUsersCount(count: number): void {
        const usersCountSpan = this.usersCount.querySelector('span');
        if (usersCountSpan) {
            usersCountSpan.textContent = `${count} usuários`;
        }
    }

    private updateUI(): void {
        this.updateConnectionStatus(false);
        this.updateUsersCount(0);
    }

    private scrollToBottom(): void {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }

    private showNotification(message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;

        this.notificationContainer.appendChild(notification);

        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);

        notification.addEventListener('click', () => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        });
    }

    private escapeHtml(text: string): string {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new ChatApp();
});

