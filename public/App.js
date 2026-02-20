const TILE_SIZE = 32;

class GameScene extends Phaser.Scene {
  constructor() { super({ key: 'GameScene' }); }

  // Load your art assets before the game starts
  preload() {
    // Load the background tiles and the Tiled JSON map
    this.load.image('tiles', 'assets/tiles.png');
    this.load.tilemapTiledJSON('map', 'assets/map.json');

    // Load the player. Assuming a standard 32x32 character sprite with multiple frames
    this.load.spritesheet('player', 'assets/player.png', {
      frameWidth: 32,
      frameHeight: 32
    });
  }

  create() {
    // Ask the user for their name before connecting!
    const myName = prompt("Enter your character name:") || "Player" + Math.floor(Math.random() * 1000);

    // Pass the name to the server
    this.socket = io({ query: { name: myName } });

    this.otherPlayers = this.add.group();
    // ... rest of create() remains the same
    this.cursors = this.input.keyboard.createCursorKeys();

    // Draw the background map instead of the basic grid
    const map = this.make.tilemap({ key: 'map' });
    // 'MyTilesetName' must match exactly what you named the tileset inside the Tiled app!
    const tileset = map.addTilesetImage('MyTilesetName', 'tiles');
    const groundLayer = map.createLayer('Ground', tileset, 0, 0);

    // Create walking animations
    this.createAnimations();

    // 1. Load current players
    this.socket.on('currentPlayers', (players) => {
      Object.keys(players).forEach((id) => {
        this.addPlayer(players[id], players[id].id === this.socket.id);
      });
    });

    // 2. Add new players
    this.socket.on('newPlayer', (playerInfo) => {
      this.addPlayer(playerInfo, false);
    });

    // 3. Update positions & play animations
    this.socket.on('playerMoved', (playerInfo) => {
      if (playerInfo.id === this.socket.id) {
        this.moveSprite(this.ship, playerInfo.x, playerInfo.y, playerInfo.direction);
      } else {
        this.otherPlayers.getChildren().forEach((otherPlayer) => {
          if (playerInfo.id === otherPlayer.playerId) {
            this.moveSprite(otherPlayer, playerInfo.x, playerInfo.y, playerInfo.direction);
          }
        });
      }
    });
    
    // 4. Remove disconnected players
    this.socket.on('playerDisconnected', (playerId) => {
      this.otherPlayers.getChildren().forEach((otherPlayer) => {
        if (playerId === otherPlayer.playerId) {
          if (otherPlayer.nameTag) otherPlayer.nameTag.destroy(); // Destroy the text
          otherPlayer.destroy(); // Destroy the sprite
        }
      });
    });

    this.lastMoveTime = 0;
  }

  // Define which frames belong to which animation
  createAnimations() {
    // Adjust the 'start' and 'end' frames based on your specific player.png
    this.anims.create({ key: 'walk-down', frames: this.anims.generateFrameNumbers('player', { start: 0, end: 2 }), frameRate: 10, repeat: -1 });
    this.anims.create({ key: 'walk-left', frames: this.anims.generateFrameNumbers('player', { start: 3, end: 5 }), frameRate: 10, repeat: -1 });
    this.anims.create({ key: 'walk-right', frames: this.anims.generateFrameNumbers('player', { start: 6, end: 8 }), frameRate: 10, repeat: -1 });
    this.anims.create({ key: 'walk-up', frames: this.anims.generateFrameNumbers('player', { start: 9, end: 11 }), frameRate: 10, repeat: -1 });
  }

  update(time) {
    if (time - this.lastMoveTime > 150) {
      if (this.cursors.left.isDown) { this.socket.emit('move', 'left'); this.lastMoveTime = time; }
      else if (this.cursors.right.isDown) { this.socket.emit('move', 'right'); this.lastMoveTime = time; }
      else if (this.cursors.up.isDown) { this.socket.emit('move', 'up'); this.lastMoveTime = time; }
      else if (this.cursors.down.isDown) { this.socket.emit('move', 'down'); this.lastMoveTime = time; }
    }
  }

  addPlayer(playerInfo, isLocalPlayer) {
    const pixelX = playerInfo.x * TILE_SIZE + (TILE_SIZE / 2);
    const pixelY = playerInfo.y * TILE_SIZE + (TILE_SIZE / 2);

    const sprite = this.add.sprite(pixelX, pixelY, 'player');
    sprite.setTint(playerInfo.color);

    // Create the Nametag Text
    const nameTag = this.add.text(pixelX, pixelY - 22, playerInfo.name, {
      fontFamily: 'Arial',
      fontSize: '12px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3 // Gives it a nice black outline so it's readable anywhere
    }).setOrigin(0.5, 1); // Centers the text horizontally, anchors it to the bottom

    // Attach the nametag to the sprite so we can access it later
    sprite.nameTag = nameTag;

    // Give the sprite a continuous "breathing" motion
    sprite.idleTween = this.tweens.add({
      targets: sprite,
      scaleY: 0.90, // Squash height down by 10%
      scaleX: 1.05, // Stretch width out by 5%
      duration: 500, // Half a second per breath
      yoyo: true,    // Go back to normal smoothly
      repeat: -1,    // Loop infinitely
      ease: 'Sine.easeInOut'
    });

    // Ensure they start on the middle "standing" frame facing down
    sprite.setFrame(1);

    if (isLocalPlayer) {
      this.ship = sprite;
    } else {
      sprite.playerId = playerInfo.id;
      this.otherPlayers.add(sprite);
    }
  }

  moveSprite(sprite, gridX, gridY, direction) {
    const pixelX = gridX * TILE_SIZE + (TILE_SIZE / 2);
    const pixelY = gridY * TILE_SIZE + (TILE_SIZE / 2);

    if (sprite.idleTween) sprite.idleTween.pause();
    sprite.setScale(1, 1);

    if (direction) sprite.anims.play(`walk-${direction}`, true);

    this.tweens.add({
      targets: sprite,
      x: pixelX,
      y: pixelY,
      duration: 150,
      ease: 'Linear',
      // Update the nametag position to match the sprite every frame of the animation
      onUpdate: () => {
        sprite.nameTag.x = sprite.x;
        sprite.nameTag.y = sprite.y - 22; // Keep it 22 pixels above the character
      },
      onComplete: () => {
        sprite.anims.stop();
        const idleFrames = { 'down': 1, 'left': 4, 'right': 7, 'up': 10 };
        if (direction) sprite.setFrame(idleFrames[direction]);
        if (sprite.idleTween) sprite.idleTween.resume();
      }
    });
  }
}

const config = {
  type: Phaser.AUTO,
  width: 640,
  height: 640,
  pixelArt: true, // This keeps your 2D pixel art crisp!
  scene: [GameScene]
};

const game = new Phaser.Game(config);