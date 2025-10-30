package main

import (
	"fmt"
	"net/http"

	"github.com/gorilla/websocket"
)

type IMessage interface{}

type Message struct {
	User string `json:"user"`
	Msg  string `json:"message"`
}

var (
	broadcast = make(chan Message)
	clients   = make(map[*websocket.Conn]bool)
	upgrader  = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin: func(r *http.Request) bool {
			return true
		},
	}
)

func handle_connections(w http.ResponseWriter, r *http.Request) {
	ws, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		fmt.Println("Erro ao fazer upgrade:", err)
		return
	}
	defer ws.Close()

	clients[ws] = true

	for {
		var msg Message
		if err := ws.ReadJSON(&msg); err != nil {
			delete(clients, ws)
			break
		}
		broadcast <- msg
	}
}

func handle_messages() {
	for {
		msg := <-broadcast
		for client := range clients {
			if err := client.WriteJSON(msg); err != nil {
				client.Close()
				delete(clients, client)
			}
		}
	}
}

func main() {

	fs := http.FileServer(http.Dir("static/."))

	http.Handle("/", fs)
	http.HandleFunc("/ws", handle_connections)

	go handle_messages()

	fmt.Println("Servidor iniciado em :8080")
	if err := http.ListenAndServe(":8080", nil); err != nil {
		fmt.Println("Erro ao iniciar servidor:", err)
	}
}

