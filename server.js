const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs'); // File System module to read our map file

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(__dirname + '/public'));

const players = {};
const GRID_SIZE = 20;
const playerColors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xff8800, 0x8800ff];

// Load the map data into the server's memory
const mapData = JSON.parse(fs.readFileSync(__dirname + '/public/assets/map.json', 'utf8'));
const mapTiles = mapData.layers[0].data; 

// Helper function to check if a tile is walkable
// Tile IDs: 1 = Grass, 2 = Dirt, 3 = Water, 4 = Stone
function isWalkable(gridX, gridY) {
    // 1. Block if they try to walk off the edge of the map
    if (gridX < 0 || gridX >= GRID_SIZE || gridY < 0 || gridY >= GRID_SIZE) return false;
    
    // 2. Calculate the 1D array index
    const tileIndex = (gridY * GRID_SIZE) + gridX;
    const tileId = mapTiles[tileIndex];

    // 3. Only allow movement if the tile is Grass (1) or Dirt (2)
    return tileId === 1 || tileId === 2;
}

io.on('connection', (socket) => {
    // Grab the name the player sent, or give them a default one
    const playerName = socket.handshake.query.name || 'Anonymous';
    
    console.log(`${playerName} connected: ${socket.id}`);

    let startX, startY;
    do {
        startX = Math.floor(Math.random() * GRID_SIZE);
        startY = Math.floor(Math.random() * GRID_SIZE);
    } while (!isWalkable(startX, startY));

    players[socket.id] = {
        x: startX,
        y: startY,
        id: socket.id,
        color: playerColors[Math.floor(Math.random() * playerColors.length)],
        name: playerName // <-- Save it to the server's player object
    };
    
    socket.emit('currentPlayers', players);
    socket.broadcast.emit('newPlayer', players[socket.id]);

    socket.on('move', (direction) => {
        const player = players[socket.id];
        
        // Temporarily calculate where they WANT to go
        let nextX = player.x;
        let nextY = player.y;

        if (direction === 'up') nextY -= 1;
        if (direction === 'down') nextY += 1;
        if (direction === 'left') nextX -= 1;
        if (direction === 'right') nextX += 1;

        // Only update their actual position if the target tile is walkable!
        if (isWalkable(nextX, nextY)) {
            player.x = nextX;
            player.y = nextY;
        }

        // We always save the direction, so they turn to face the rock even if they can't walk through it
        player.direction = direction; 

        io.emit('playerMoved', player);
    });

    socket.on('disconnect', () => {
        console.log(`Player disconnected: ${socket.id}`);
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Game server running on port ${PORT}`);
});
