/* 固定字符：25×5 = 100 个 */
// Remove the old fixedChars definition
// Instead, generate fixedChars from idioms in window.idiomDatabase
function getFixedChars() {
    const idioms = Object.keys(window.idiomDatabase);
    let chars = idioms.join('').split('');
    // Repeat as needed to fill 100 chars
    while (chars.length < 100) {
        chars = chars.concat(chars);
    }
    return chars.slice(0, 100);
}

function getRandomChar() {
    // Use all idiom chars for random effect
    const idioms = Object.keys(window.idiomDatabase);
    const chars = idioms.join('').split('');
    return chars[Math.floor(Math.random() * chars.length)];
}

function animateLayerToChar(layer, finalChar, delayBase) {
    let times = Math.floor(Math.random() * 7) + 8; // 8~14 times
    let interval = 40;
    let count = 0;
    function roll() {
        if (count < times) {
            layer.textContent = getRandomChar();
            count++;
            setTimeout(roll, interval);
        } else {
            layer.textContent = finalChar;
            layer.dataset.char = finalChar;
        }
    }
    setTimeout(roll, delayBase);
}
// idiomDatabase will be loaded from idioms.js

const LAYERS_COUNT = 4;
const LAYER_COLORS = ['#ffffff','#ffffff','#ffffff','#ffffff'];

let selectedTiles = [], matchedIdioms = [];
let undoStack = [], undoLeft = 1, shuffleLeft = 1;
// Add a variable for max selected slots
let maxSelectedTiles = 10;

function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/* 初始化 */
function initGame(){
    selectedTiles = [], matchedIdioms = [], undoStack = [], undoLeft = 1, shuffleLeft = 1;
    maxSelectedTiles = 10;
    const container = document.getElementById('tilesContainer');
    container.innerHTML = '';
    // Prepare 4 layers of 25 chars each, shuffled per layer
    let chars = getFixedChars();
    let layersChars = [];
    for (let l = 0; l < LAYERS_COUNT; l++) {
        let layer = chars.slice(l * 25, (l + 1) * 25);
        shuffleArray(layer);
        layersChars.push(layer);
    }
    for(let pos=0; pos<25; pos++){
        const tile = document.createElement('div');
        tile.className = 'tile';
        tile.dataset.pos = pos;
        /* 4 层叠放，每层都有不同的偏移 */
        for(let l=0; l<LAYERS_COUNT; l++){
            const layer = document.createElement('div');
            layer.className = 'layer';
            // Remove background color to let the background image show
            // layer.style.backgroundColor = LAYER_COLORS[l];
            layer.style.zIndex = LAYERS_COUNT - l;   // layer 0 在最上层 (z-index: 4)
            // Start with a random char, then animate to final
            layer.textContent = layersChars[l][pos];
            layer.dataset.char = layersChars[l][pos];
            layer.dataset.layer = l;
            // 所有层都可见，但只有最上层可以交互
            layer.style.pointerEvents = (l === 0) ? 'auto' : 'none';
            tile.appendChild(layer);
        }
        tile.onclick = () => clickTile(tile, pos);
        container.appendChild(tile);
    }
    updateUI();
    updateScore();
    updateSelectedWords(); // Ensure slots are visible from the start
    let lastElim = document.getElementById('lastEliminatedIdiom');
    if (!lastElim) {
        lastElim = document.createElement('div');
        lastElim.id = 'lastEliminatedIdiom';
        lastElim.style.textAlign = 'center';
        lastElim.style.fontSize = '18px';
        lastElim.style.color = '#764ba2';
        lastElim.style.background = '#fff8ea';
        lastElim.style.borderRadius = '10px';
        lastElim.style.margin = '10px 0 15px 0';
        lastElim.style.padding = '8px 0';
        lastElim.innerHTML = '<span style="color:#555">上一次消除的成语：</span><span id="lastIdiomText" style="font-weight:bold"></span>';
        const container = document.querySelector('.game-container');
        container.insertBefore(lastElim, document.querySelector('.tools'));
    } else {
        document.getElementById('lastIdiomText').textContent = '';
    }
    // Add popup for full slots if not exists
    let fullPopup = document.getElementById('fullPopup');
    if (!fullPopup) {
        fullPopup = document.createElement('div');
        fullPopup.id = 'fullPopup';
        fullPopup.style.display = 'none';
        fullPopup.style.position = 'fixed';
        fullPopup.style.left = '0';
        fullPopup.style.top = '0';
        fullPopup.style.width = '100vw';
        fullPopup.style.height = '100vh';
        fullPopup.style.background = 'rgba(0,0,0,0.5)';
        fullPopup.style.zIndex = '3000';
        fullPopup.innerHTML = `
          <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff;padding:30px 20px;border-radius:15px;text-align:center;min-width:220px;">
            <div style="font-size:20px;color:#764ba2;margin-bottom:18px;">格子已用完！</div>
            <div style="color:#555;margin-bottom:18px;">请选择：</div>
            <button id="endGameBtn" style="margin:0 10px 0 0;padding:8px 18px;background:#764ba2;color:#fff;border:none;border-radius:8px;font-size:16px;cursor:pointer;">结束游戏</button>
            <button id="addSlotBtn" style="padding:8px 18px;background:#667eea;color:#fff;border:none;border-radius:8px;font-size:16px;cursor:pointer;">增加两个格子</button>
          </div>
        `;
        document.body.appendChild(fullPopup);
        document.getElementById('endGameBtn').onclick = function() {
            fullPopup.style.display = 'none';
            const left = document.querySelectorAll('.layer:not(.removed)').length;
            if (left > 0) {
                // Show regret message and ask to restart
                showRegretPopup();
            } else {
                document.getElementById('finalScore').textContent = matchedIdioms.length;
                document.getElementById('winMessage').style.display = 'block';
            }
        };
        document.getElementById('addSlotBtn').onclick = function() {
            fullPopup.style.display = 'none';
            maxSelectedTiles += 2;
            // No need to change selectedTiles, just allow more selections
            updateSelectedWords();
        };
    }
}

// In clickTile, refactor so that if the user tries to select when full, we remember the pending selection and re-attempt it after increasing slots
let pendingTile = null;
function clickTile(tile, pos){
    const layers = tile.querySelectorAll('.layer');
    // Find the topmost visible (not removed) layer: layer 0 should be on top
    const topLayer = Array.from(layers)
        .filter(l=>!l.classList.contains('removed'))
        .sort((a,b)=>+a.dataset.layer-+b.dataset.layer)[0]; // 找到layer 0
    
    
    if(selectedTiles.length >= maxSelectedTiles){
        pendingTile = {tile, pos};
        showFullPopup();
        return;
    }
    topLayer.classList.add('removed');
    // Show the next layer (next higher data-layer) if it exists
    const availableLayers = Array.from(layers)
        .filter(l=>!l.classList.contains('removed'))
        .sort((a,b)=>+a.dataset.layer-+b.dataset.layer);
    
    // 找到剩余层中最小的layer号作为下一层
    const nextLayer = Array.from(layers)
    .filter(l => !l.classList.contains('removed') && +l.dataset.layer > +topLayer.dataset.layer)
    .sort((a, b) => +a.dataset.layer - +b.dataset.layer)[0];

if (nextLayer) {
    nextLayer.style.display = '';
    nextLayer.style.pointerEvents = 'auto'; // 启用点击
}
    undoStack.push({pos, layer: +topLayer.dataset.layer, char: topLayer.dataset.char});
    selectedTiles.push({char: topLayer.dataset.char});
    playBubbleSound();
    updateSelectedWords();
    checkForIdiom();
}

/* 撤销：恢复最近挖洞的层 */
function undo(){
    if(undoStack.length === 0 || undoLeft <= 0) return;
    const last = undoStack.pop();
    const layers = document.querySelectorAll(`.tile[data-pos="${last.pos}"] .layer`);
    const layer = Array.from(layers).find(l => +l.dataset.layer === last.layer);
    layer.classList.remove('removed');
    // Hide the layer above (lower data-layer) if it exists
    const aboveLayer = Array.from(layers)
        .filter(l => +l.dataset.layer < last.layer && !l.classList.contains('removed'))
        .sort((a,b)=>+b.dataset.layer-+a.dataset.layer)[0];
    if (aboveLayer) {
        aboveLayer.style.pointerEvents = 'none';
    }
    selectedTiles = selectedTiles.filter(t=>t.char !== last.char);
    undoLeft--;
    updateUI();
    updateSelectedWords();
}

/* 打乱：仅重排剩余未挖字符（同格内） */
function shuffleTiles() {
    if (shuffleLeft <= 0) return;

    // 收集所有未被移除的层
    const remainingLayers = Array.from(document.querySelectorAll('.layer:not(.removed)'));

    // 获取所有字符
    const remainingChars = remainingLayers.map(l => l.textContent);

    // 打乱字符顺序
    shuffleArray(remainingChars);

    // 重新分配字符，并同步 textContent 和 dataset.char
    for (let i = 0; i < remainingLayers.length; i++) {
        remainingLayers[i].textContent = remainingChars[i];
        remainingLayers[i].dataset.char = remainingChars[i];
    }

    shuffleLeft--;
    updateUI();
}

/* 更新已选字 */
function updateSelectedWords(){
    const container = document.getElementById('selectedWords');
    container.innerHTML = '';
    for (let i = 0; i < maxSelectedTiles; i++) {
        const slot = document.createElement('div');
        slot.className = 'selected-slot';
        if (selectedTiles[i]) {
            const span = document.createElement('span');
            span.className = 'selected-word';
            span.textContent = selectedTiles[i].char;
            slot.appendChild(span);
        }
        container.appendChild(slot);
    }
}

/* 检查 4 字成语（顺序无关） */
function checkForIdiom(){
    if(selectedTiles.length < 4) return;

    // 把已选字符排序后比对
    const chars = selectedTiles.map(t=>t.char);
    const idiomSet = new Set(Object.keys(window.idiomDatabase).map(k => [...k].sort().join('')));
    const combos   = getCombinations(chars, 4);

    for(const combo of combos){
        const sorted = combo.sort().join('');
        if(idiomSet.has(sorted)){
            const original = Object.keys(window.idiomDatabase).find(k => [...k].sort().join('') === sorted);
            matchIdiom(original, combo);
            return;
        }
    }
}
function getCombinations(arr, k){
    const res = [];
    const helper = (start, path)=>{
        if(path.length === k){ res.push([...path]); return; }
        for(let i=start; i<arr.length; i++){
            path.push(arr[i]);
            helper(i+1, path);
            path.pop();
        }
    };
    helper(0, []);
    return res;
}

/* 自动消除成语（顺序无关） */
function matchIdiom(idiom, comboChars){
    playBlingSound();
    matchedIdioms.push({idiom, explanation: window.idiomDatabase[idiom]});
    updateLastEliminatedIdiom(idiom);

    // 找出组成该成语的 4 个字符（无论顺序）
    const targetSet = new Set(idiom.split(''));
    const toRemove = [];
    const chars = [...targetSet];
    for(const c of chars){
        const idx = selectedTiles.findIndex(t => !toRemove.includes(t) && t.char === c);
        if(idx !== -1) toRemove.push(selectedTiles[idx]);
    }

    // 挖洞动画
    toRemove.forEach(t=>{
        document.querySelectorAll('.tile').forEach(tile=>{
            const layer = tile.querySelector('.layer');
            if(layer && layer.textContent === t.char && !layer.classList.contains('removed')){
                layer.classList.add('removed');
            }
        });
    });

    selectedTiles = selectedTiles.filter(t => !toRemove.includes(t));
    updateSelectedWords();
    updateScore();

    /* 胜利判定 */
    const left = document.querySelectorAll('.layer:not(.removed)').length;
    if(left === 0){
        document.getElementById('finalScore').textContent = matchedIdioms.length;
        document.getElementById('winMessage').style.display = 'block';
    }
    // In matchIdiom, after eliminating idiom, always check if selectedTiles.length > maxSelectedTiles and if so, hide popup (in case user matches idiom at full slots)
    if (selectedTiles.length < maxSelectedTiles) {
        const popup = document.getElementById('fullPopup');
        if (popup) popup.style.display = 'none';
    }
}

function showHistory(){
    const modal = document.getElementById('historyModal');
    const history = document.getElementById('idiomHistory');
    history.innerHTML = '';
    matchedIdioms.forEach(item=>{
        const div = document.createElement('div');
        div.className = 'idiom-item';
        div.innerHTML = `<div class="idiom-text">${item.idiom}</div><div class="idiom-explanation">${item.explanation}</div>`;
        history.appendChild(div);
    });
    modal.style.display = 'block';
}
function closeHistory(){document.getElementById('historyModal').style.display='none';}
function updateUI(){
    document.getElementById('undoBtn').textContent   = `撤销(${undoLeft})`;
    document.getElementById('shuffleBtn').textContent = `打乱(${shuffleLeft})`;
    document.getElementById('undoBtn').disabled   = undoLeft   <= 0;
    document.getElementById('shuffleBtn').disabled = shuffleLeft <= 0;
}
function updateScore(){document.getElementById('score').textContent = matchedIdioms.length;}
function resetGame(){
    document.getElementById('winMessage').style.display='none';
    initGame();
}

function updateLastEliminatedIdiom(idiom) {
    const lastText = document.getElementById('lastIdiomText');
    if (lastText) lastText.textContent = idiom || '';
}

function showFullPopup() {
    const popup = document.getElementById('fullPopup');
    if (popup) popup.style.display = 'block';
}

function showRegretPopup() {
    let regretPopup = document.getElementById('regretPopup');
    if (!regretPopup) {
        regretPopup = document.createElement('div');
        regretPopup.id = 'regretPopup';
        regretPopup.style.position = 'fixed';
        regretPopup.style.left = '0';
        regretPopup.style.top = '0';
        regretPopup.style.width = '100vw';
        regretPopup.style.height = '100vh';
        regretPopup.style.background = 'rgba(0,0,0,0.5)';
        regretPopup.style.zIndex = '4000';
        regretPopup.innerHTML = `
          <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff;padding:30px 20px;border-radius:15px;text-align:center;min-width:220px;">
            <div style="font-size:20px;color:#764ba2;margin-bottom:18px;">很遗憾，游戏未完成。</div>
            <div style="color:#555;margin-bottom:18px;">是否重新开始？</div>
            <button id="restartBtn" style="padding:8px 18px;background:#667eea;color:#fff;border:none;border-radius:8px;font-size:16px;cursor:pointer;">重新开始</button>
          </div>
        `;
        document.body.appendChild(regretPopup);
        document.getElementById('restartBtn').onclick = function() {
            regretPopup.style.display = 'none';
            // Clear selectedTiles and reset UI for the 10 slots area
            selectedTiles = [];
            updateSelectedWords();
            // Also re-initialize the game
            initGame();
        };
    }
    regretPopup.style.display = 'block';
}

function playBubbleSound() {
    const audio = new Audio('bubble.mp3');
    audio.play();
}

function playBlingSound() {
    const audio = new Audio('bling.mp3');
    audio.play();
}

initGame(); 