const TILE_SIZE = 32;
const PLAYER_SPEED = 2.4;
const GHOST_SPEED = 2.15;
const familyTokens = ["RO", "EL", "YO", "RA", "ED", "LE", "BR", "LO"];
const chaserNames = ["Ronnie", "Elana", "Brett", "Lori"];

const levelMap = [
  "#####################",
  "#....G....#....G....#",
  "#.###.###.#.###.###.#",
  "#o###.###.#.###.###o#",
  "#...................#",
  "#.###.#.#####.#.###.#",
  "#.....#...#...#.....#",
  "#####.### # ###.#####",
  "#####.#       #.#####",
  "#####.# ## ## #.#####",
  "#......... .........#",
  "#.###.###.#.###.###.#",
  "#o..#.....#.....#..o#",
  "###.#.#.#####.#.#.###",
  "#.....#...P...#.....#",
  "#.#######.#.#######.#",
  "#...................#",
  "#####################",
];

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const statusEl = document.getElementById("status");
const restartButton = document.getElementById("restart");
const controlButtons = document.querySelectorAll("[data-direction]");

let walls = [];
let pellets = [];
let powerPellets = [];
let ghosts = [];
let player = null;
let score = 0;
let lives = 3;
let gameState = "playing";
let frightenedTimer = 0;
let animationFrameId = null;
let playerSpawn = null;
let ghostSpawns = [];
let tokenIndex = 0;
let ghostNameIndex = 0;

function createLevel() {
  walls = [];
  pellets = [];
  powerPellets = [];
  ghosts = [];
  ghostSpawns = [];
  tokenIndex = 0;
  ghostNameIndex = 0;

  levelMap.forEach((row, rowIndex) => {
    row.split("").forEach((cell, colIndex) => {
      const x = colIndex * TILE_SIZE;
      const y = rowIndex * TILE_SIZE;

      if (cell === "#") {
        walls.push({ x, y, width: TILE_SIZE, height: TILE_SIZE });
      }

      if (cell === ".") {
        pellets.push({
          x: x + TILE_SIZE / 2,
          y: y + TILE_SIZE / 2,
          eaten: false,
          label: familyTokens[tokenIndex % familyTokens.length],
        });
        tokenIndex += 1;
      }

      if (cell === "o") {
        powerPellets.push({
          x: x + TILE_SIZE / 2,
          y: y + TILE_SIZE / 2,
          eaten: false,
          label: "SZ",
        });
      }

      if (cell === "P") {
        playerSpawn = {
          x: x + TILE_SIZE / 2,
          y: y + TILE_SIZE / 2,
        };

        player = {
          ...playerSpawn,
          radius: 13,
          direction: { x: 0, y: 0 },
          nextDirection: { x: 0, y: 0 },
          mouthPhase: 0,
        };
      }

      if (cell === "G") {
        const ghostOffsets = [
          { dx: -10, dy: 0, color: "#ff595e" },
          { dx: 10, dy: 0, color: "#8ac926" },
        ];

        ghostOffsets.forEach((ghost, index) => {
          const spawn = {
            x: x + TILE_SIZE / 2 + ghost.dx,
            y: y + TILE_SIZE / 2 + ghost.dy,
            color: ghost.color,
            name: chaserNames[ghostNameIndex % chaserNames.length],
            direction: index % 2 === 0 ? { x: 1, y: 0 } : { x: -1, y: 0 },
          };

          ghostNameIndex += 1;
          ghostSpawns.push(spawn);
          ghosts.push({
            x: spawn.x,
            y: spawn.y,
            radius: 13,
            color: spawn.color,
            name: spawn.name,
            direction: { ...spawn.direction },
          });
        });
      }
    });
  });
}

function rectCircleCollision(circle, rect, padding = 3) {
  return (
    circle.x + circle.radius - padding > rect.x &&
    circle.x - circle.radius + padding < rect.x + rect.width &&
    circle.y + circle.radius - padding > rect.y &&
    circle.y - circle.radius + padding < rect.y + rect.height
  );
}

function canMove(entity, direction, speed) {
  const testCircle = {
    x: entity.x + direction.x * speed,
    y: entity.y + direction.y * speed,
    radius: entity.radius,
  };

  return !walls.some((wall) => rectCircleCollision(testCircle, wall));
}

function resetPositions() {
  player = {
    ...playerSpawn,
    radius: 13,
    direction: { x: 0, y: 0 },
    nextDirection: { x: 0, y: 0 },
    mouthPhase: 0,
  };

  ghosts = ghostSpawns.map((spawn) => ({
    x: spawn.x,
    y: spawn.y,
    radius: 13,
    color: spawn.color,
    name: spawn.name,
    direction: { ...spawn.direction },
  }));
}

function atTileCenter(entity, tolerance = 3) {
  const centerX = Math.round((entity.x - TILE_SIZE / 2) / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
  const centerY = Math.round((entity.y - TILE_SIZE / 2) / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;

  return Math.abs(entity.x - centerX) <= tolerance && Math.abs(entity.y - centerY) <= tolerance;
}

function setStatus(nextStatus) {
  statusEl.textContent = nextStatus;
}

function updateHUD() {
  scoreEl.textContent = String(score);
  livesEl.textContent = String(lives);
}

function eatPellets() {
  pellets.forEach((pellet) => {
    if (pellet.eaten) {
      return;
    }

    const distance = Math.hypot(player.x - pellet.x, player.y - pellet.y);
    if (distance < player.radius + 5) {
      pellet.eaten = true;
      score += 10;
    }
  });

  powerPellets.forEach((pellet) => {
    if (pellet.eaten) {
      return;
    }

    const distance = Math.hypot(player.x - pellet.x, player.y - pellet.y);
    if (distance < player.radius + 8) {
      pellet.eaten = true;
      score += 50;
      frightenedTimer = 420;
    }
  });
}

function movePlayer() {
  if (canMove(player, player.nextDirection, PLAYER_SPEED)) {
    player.direction = player.nextDirection;
  }

  if (canMove(player, player.direction, PLAYER_SPEED)) {
    player.x += player.direction.x * PLAYER_SPEED;
    player.y += player.direction.y * PLAYER_SPEED;
  }

  if (player.x < -player.radius) {
    player.x = canvas.width + player.radius;
  } else if (player.x > canvas.width + player.radius) {
    player.x = -player.radius;
  }
}

function pickGhostDirection(ghost) {
  const options = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ].filter((direction) => canMove(ghost, direction, GHOST_SPEED));

  if (options.length === 0) {
    return;
  }

  if (frightenedTimer > 0) {
    const randomIndex = Math.floor(Math.random() * options.length);
    ghost.direction = options[randomIndex];
    return;
  }

  const reverse = { x: -ghost.direction.x, y: -ghost.direction.y };
  const preferredOptions =
    options.length > 1
      ? options.filter((direction) => direction.x !== reverse.x || direction.y !== reverse.y)
      : options;

  let bestDirection = preferredOptions[0];
  let bestDistance = Infinity;

  preferredOptions.forEach((direction) => {
    const nextX = ghost.x + direction.x * TILE_SIZE;
    const nextY = ghost.y + direction.y * TILE_SIZE;
    const distance = Math.hypot(player.x - nextX, player.y - nextY);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestDirection = direction;
    }
  });

  ghost.direction = bestDirection;
}

function moveGhosts() {
  ghosts.forEach((ghost) => {
    const centered = atTileCenter(ghost);

    if (!canMove(ghost, ghost.direction, GHOST_SPEED) || centered) {
      pickGhostDirection(ghost);
    }

    if (canMove(ghost, ghost.direction, GHOST_SPEED)) {
      ghost.x += ghost.direction.x * GHOST_SPEED;
      ghost.y += ghost.direction.y * GHOST_SPEED;
    }
  });
}

function handleGhostCollisions() {
  for (const ghost of ghosts) {
    const distance = Math.hypot(player.x - ghost.x, player.y - ghost.y);
    if (distance >= player.radius + ghost.radius - 2) {
      continue;
    }

    if (frightenedTimer > 0) {
      score += 200;
      const respawn = ghostSpawns.find((spawn) => spawn.name === ghost.name) || ghostSpawns[0];
      ghost.x = respawn.x;
      ghost.y = respawn.y;
      ghost.direction = { ...respawn.direction };
      continue;
    }

    lives -= 1;
    updateHUD();

    if (lives <= 0) {
      gameState = "lost";
      setStatus("Game Over");
      return;
    }

    frightenedTimer = 0;
    resetPositions();
    setStatus("Playing");
    return;
  }
}

function checkWin() {
  const pelletsLeft = pellets.some((pellet) => !pellet.eaten);
  const powerPelletsLeft = powerPellets.some((pellet) => !pellet.eaten);

  if (!pelletsLeft && !powerPelletsLeft) {
    gameState = "won";
    setStatus("You Win");
  }
}

function drawWalls() {
  ctx.fillStyle = "#3a86ff";
  walls.forEach((wall) => {
    ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.strokeRect(wall.x + 2, wall.y + 2, wall.width - 4, wall.height - 4);
  });
}

function drawPellets() {
  pellets.forEach((pellet) => {
    if (pellet.eaten) {
      return;
    }

    ctx.fillStyle = "#f1fa8c";
    ctx.beginPath();
    ctx.arc(pellet.x, pellet.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#08101b";
    ctx.font = "6px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pellet.label, pellet.x, pellet.y + 2);
  });

  powerPellets.forEach((pellet) => {
    if (pellet.eaten) {
      return;
    }

    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(pellet.x, pellet.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#08101b";
    ctx.font = "7px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pellet.label, pellet.x, pellet.y + 3);
  });
}

function drawPlayer() {
  const facing = Math.atan2(player.direction.y, player.direction.x || 1);
  const mouthOpen = Math.abs(Math.sin(player.mouthPhase)) * 0.35 + 0.18;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(facing);
  ctx.fillStyle = "#ffca3a";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, player.radius, mouthOpen, Math.PI * 2 - mouthOpen);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#132238";
  ctx.beginPath();
  ctx.arc(3, -7, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SABRINA", player.x, player.y - 18);
}

function drawGhost(ghost) {
  const frightened = frightenedTimer > 0;
  ctx.save();
  ctx.translate(ghost.x, ghost.y);

  ctx.fillStyle = frightened ? "#6a4c93" : ghost.color;
  ctx.beginPath();
  ctx.arc(0, -2, ghost.radius, Math.PI, 0);
  ctx.lineTo(ghost.radius, ghost.radius);
  ctx.lineTo(ghost.radius / 2, ghost.radius - 4);
  ctx.lineTo(0, ghost.radius);
  ctx.lineTo(-ghost.radius / 2, ghost.radius - 4);
  ctx.lineTo(-ghost.radius, ghost.radius);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-4, -2, 3.2, 0, Math.PI * 2);
  ctx.arc(4, -2, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#132238";
  ctx.beginPath();
  ctx.arc(-4, -2, 1.4, 0, Math.PI * 2);
  ctx.arc(4, -2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(ghost.name.toUpperCase(), ghost.x, ghost.y - 18);
}

function drawOverlay() {
  if (gameState === "playing") {
    return;
  }

  ctx.fillStyle = "rgba(2, 6, 13, 0.74)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f7f3e9";
  ctx.textAlign = "center";
  ctx.font = "bold 42px sans-serif";
  ctx.fillText(gameState === "won" ? "Victory" : "Game Over", canvas.width / 2, canvas.height / 2 - 10);
  ctx.font = "18px sans-serif";
  ctx.fillText("Press Restart to play again", canvas.width / 2, canvas.height / 2 + 28);
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawWalls();
  drawPellets();
  drawPlayer();
  ghosts.forEach(drawGhost);
  drawOverlay();
}

function tick() {
  if (gameState === "playing") {
    movePlayer();
    moveGhosts();
    eatPellets();
    handleGhostCollisions();
    checkWin();
    player.mouthPhase += 0.22;

    if (frightenedTimer > 0) {
      frightenedTimer -= 1;
    }
  }

  updateHUD();
  render();
  animationFrameId = window.requestAnimationFrame(tick);
}

function restartGame() {
  score = 0;
  lives = 3;
  gameState = "playing";
  frightenedTimer = 0;
  setStatus("Playing");
  createLevel();
  updateHUD();
}

function setPlayerDirection(directionKey) {
  const directions = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    arrowup: { x: 0, y: -1 },
    w: { x: 0, y: -1 },
    arrowdown: { x: 0, y: 1 },
    s: { x: 0, y: 1 },
    arrowleft: { x: -1, y: 0 },
    a: { x: -1, y: 0 },
    arrowright: { x: 1, y: 0 },
    d: { x: 1, y: 0 },
  };

  const direction = directions[directionKey];
  if (!direction) {
    return false;
  }

  player.nextDirection = direction;
  return true;
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (!setPlayerDirection(key)) {
    return;
  }

  event.preventDefault();
});

controlButtons.forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    setPlayerDirection(button.dataset.direction);
  });
});

restartButton.addEventListener("click", restartGame);

restartGame();
if (animationFrameId !== null) {
  window.cancelAnimationFrame(animationFrameId);
}
tick();
