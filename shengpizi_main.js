const LAYERS_COUNT = 4;
const LAYER_COLORS = ['#ffffff','#f2f2f2','#e5e5e5','#d9d9d9'];
let selectedTiles = [], matchedPairs = [];
let undoStack = [], undoLeft = 1, shuffleLeft = 1;
let maxSelectedTiles = 10;

function getFixedChars() {
    let chars = window.shengpiziList.map(x => x.char);
    while (chars.length < 100) chars = chars.concat(chars);
    return chars.slice(0, 100);
}

function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function getLayerTiles() {
    // 12 chars, 13 pinyins (or vice versa, alternate by layer)
    const chars = window.shengpiziList.map(x => x.char);
    const pinyins = window.shengpiziList.map(x => x.pinyin);
    let charTiles = [], pinyinTiles = [];
    while (charTiles.length < 12) charTiles = charTiles.concat(chars);
    while (pinyinTiles.length < 13) pinyinTiles = pinyinTiles.concat(pinyins);
    charTiles = charTiles.slice(0, 12);
    pinyinTiles = pinyinTiles.slice(0, 13);
    shuffleArray(charTiles);
    shuffleArray(pinyinTiles);
    return shuffleArray([...charTiles.map(c=>({type:'char', value:c})), ...pinyinTiles.map(p=>({type:'pinyin', value:p}))]);
}

function initGame(){
    selectedTiles = [], matchedPairs = [], undoStack = [], undoLeft = 1, shuffleLeft = 1;
    maxSelectedTiles = 10;
    const container = document.getElementById('tilesContainer');
    container.innerHTML = '';
    let layersTiles = [];
    for (let l = 0; l < LAYERS_COUNT; l++) {
        layersTiles.push(getLayerTiles());
    }
    
    // Create layers with offset positioning
    for (let l = 0; l < LAYERS_COUNT; l++) {
        const layerContainer = document.createElement('div');
        layerContainer.className = 'layer-container';
        layerContainer.style.position = 'absolute';
        layerContainer.style.inset = '0';
        layerContainer.style.display = 'grid';
        layerContainer.style.gridTemplateColumns = 'repeat(5, 1fr)';
        layerContainer.style.gridTemplateRows = 'repeat(5, 1fr)';
        layerContainer.style.gap = '6px';
        layerContainer.style.zIndex = LAYERS_COUNT - l;
        
        // Add offset for each layer (half tile width)
        const offsetX = (l * 10) % 20; // 10px offset per layer, more visible
        const offsetY = (l * 10) % 20;
        layerContainer.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
        
        for(let pos=0; pos<25; pos++){
            const tile = document.createElement('div');
            tile.className = 'tile';
            tile.dataset.pos = pos;
            tile.dataset.layer = l;
            
            const layer = document.createElement('div');
            layer.className = 'layer';
            // Remove background color to let the background image show
            // layer.style.backgroundColor = LAYER_COLORS[l];
            layer.style.zIndex = LAYERS_COUNT - l;
            const info = layersTiles[l][pos];
            if(info.type === 'char'){
                layer.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;">
                  <span style="font-size:28px;line-height:1.1;">${info.value}</span>
                  <span style="font-size:14px;color:#bbb;opacity:.7;">字</span>
                </div>`;
                layer.dataset.char = info.value;
                layer.dataset.pinyin = window.shengpiziList.find(x=>x.char===info.value)?.pinyin || '';
                layer.dataset.type = 'char';
            }else{
                layer.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;">
                  <span style="font-size:22px;line-height:1.1;color:#764ba2;">${info.value}</span>
                  <span style="font-size:14px;color:#bbb;opacity:.7;">拼音</span>
                </div>`;
                layer.dataset.char = '';
                layer.dataset.pinyin = info.value;
                layer.dataset.type = 'pinyin';
            }
            layer.dataset.layer = l;
            if (l !== LAYERS_COUNT - 1) {
                layer.style.display = 'none';
            }
            tile.appendChild(layer);
            tile.onclick = () => clickTile(tile, pos);
            layerContainer.appendChild(tile);
        }
        container.appendChild(layerContainer);
    }
    updateUI();
    updateScore();
    updateSelectedWords();
    let lastElim = document.getElementById('lastEliminatedIdiom');
    if (!lastElim) {
        lastElim = document.createElement('div');
        lastElim.id = 'lastEliminatedIdiom';
        lastElim.style.textAlign = 'center';
        lastElim.style.fontSize = '18px';
        lastElim.style.color = '#764ba2';
        lastElim.style.background = '#f3eaff';
        lastElim.style.borderRadius = '10px';
        lastElim.style.margin = '10px 0 15px 0';
        lastElim.style.padding = '8px 0';
        lastElim.innerHTML = '<span style="color:#555">上一次消除的生僻字：</span><span id="lastIdiomText" style="font-weight:bold"></span>';
        const container = document.querySelector('.game-container');
        container.insertBefore(lastElim, document.querySelector('.tools'));
    } else {
        document.getElementById('lastIdiomText').textContent = '';
    }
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
                showRegretPopup();
            } else {
                document.getElementById('finalScore').textContent = matchedPairs.length;
                document.getElementById('winMessage').style.display = 'block';
            }
        };
        document.getElementById('addSlotBtn').onclick = function() {
            fullPopup.style.display = 'none';
            maxSelectedTiles += 2;
            updateSelectedWords();
        };
    }
}

let pendingTile = null;
function clickTile(tile, pos){
    const layer = tile.querySelector('.layer');
    if(!layer || layer.classList.contains('removed')) return;
    
    if(selectedTiles.length >= maxSelectedTiles){
        pendingTile = {tile, pos};
        showFullPopup();
        return;
    }
    
    layer.classList.add('removed');
    undoStack.push({pos, layer: +layer.dataset.layer, char: layer.dataset.char, pinyin: layer.dataset.pinyin, type: layer.dataset.type});
    selectedTiles.push({char: layer.dataset.char, pinyin: layer.dataset.pinyin, type: layer.dataset.type});
    playBubbleSound();
    updateSelectedWords();
    checkForPair();
}

function undo(){
    if(undoStack.length === 0 || undoLeft <= 0) return;
    const last = undoStack.pop();
    const tile = document.querySelector(`.tile[data-pos="${last.pos}"][data-layer="${last.layer}"]`);
    if (!tile) return;
    
    const layer = tile.querySelector('.layer');
    if (layer) {
        layer.classList.remove('removed');
    }
    
    selectedTiles = selectedTiles.filter(t=>t.char !== last.char);
    undoLeft--;
    updateUI();
    updateSelectedWords();
}

function shuffleTiles(){
    if(shuffleLeft <= 0) return;
    // Gather all remaining visible layers' info
    const remaining = [];
    document.querySelectorAll('.layer:not(.removed)').forEach(l=>{
        remaining.push({
            type: l.dataset.type,
            char: l.dataset.char,
            pinyin: l.dataset.pinyin
        });
    });
    shuffleArray(remaining);
    let idx=0;
    document.querySelectorAll('.layer:not(.removed)').forEach(l=>{
        const info = remaining[idx++];
        l.dataset.type = info.type;
        l.dataset.char = info.char;
        l.dataset.pinyin = info.pinyin;
        if(info.type === 'char'){
            l.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;">
              <span style="font-size:28px;line-height:1.1;">${info.char}</span>
              <span style="font-size:14px;color:#bbb;opacity:.7;">字</span>
            </div>`;
        }else{
            l.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;">
              <span style="font-size:22px;line-height:1.1;color:#764ba2;">${info.pinyin}</span>
              <span style="font-size:14px;color:#bbb;opacity:.7;">拼音</span>
            </div>`;
        }
    });
    shuffleLeft--;
    updateUI();
}

function updateSelectedWords(){
    const container = document.getElementById('selectedWords');
    container.innerHTML = '';
    for (let i = 0; i < maxSelectedTiles; i++) {
        const slot = document.createElement('div');
        slot.className = 'selected-slot';
        if (selectedTiles[i]) {
            const span = document.createElement('span');
            span.className = 'selected-word';
            if(selectedTiles[i].type === 'char'){
                span.textContent = selectedTiles[i].char;
                span.style.color = '#667eea';
            }else{
                span.textContent = selectedTiles[i].pinyin;
                span.style.color = '#764ba2';
                span.style.fontSize = '15px';
            }
            slot.appendChild(span);
        }
        container.appendChild(slot);
    }
}

function checkForPair(){
    if(selectedTiles.length < 2) return;
    // 选中一个字和一个拼音且匹配即可消除
    for(let i=0;i<selectedTiles.length-1;i++){
        for(let j=i+1;j<selectedTiles.length;j++){
            const a = selectedTiles[i], b = selectedTiles[j];
            if(a.type !== b.type && ((a.type==='char' && a.pinyin===b.pinyin) || (b.type==='char' && b.pinyin===a.pinyin))){
                matchPair(a, b, a.type==='char'?a.pinyin:b.pinyin);
                return;
            }
        }
    }
}

function matchPair(tile1, tile2, pinyin){
    matchedPairs.push({chars: [tile1.char, tile2.char], pinyin});
    // 挖洞动画
    [tile1, tile2].forEach(t=>{
        document.querySelectorAll('.tile').forEach(tile=>{
            const layer = tile.querySelector('.layer');
            if(layer && layer.textContent === t.char && !layer.classList.contains('removed')){
                layer.classList.add('removed');
            }
        });
    });
    selectedTiles = selectedTiles.filter(t => t.char !== tile1.char && t.char !== tile2.char);
    updateSelectedWords();
    updateScore();
    updateLastEliminatedPair(tile1.char, tile2.char, pinyin);
    // 胜利判定
    const left = document.querySelectorAll('.layer:not(.removed)').length;
    if(left === 0){
        document.getElementById('finalScore').textContent = matchedPairs.length;
        document.getElementById('winMessage').style.display = 'block';
    }
}

function showHistory(){
    const modal = document.getElementById('historyModal');
    const history = document.getElementById('idiomHistory');
    history.innerHTML = '';
    matchedPairs.forEach(item=>{
        const div = document.createElement('div');
        div.className = 'idiom-item';
        div.innerHTML = `<div class="idiom-text">${item.chars.join('、')}</div><div class="idiom-explanation">拼音：${item.pinyin}</div>`;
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
function updateScore(){document.getElementById('score').textContent = matchedPairs.length;}
function resetGame(){
    document.getElementById('winMessage').style.display='none';
    initGame();
}
function updateLastEliminatedPair(char1, char2, pinyin) {
    const lastText = document.getElementById('lastIdiomText');
    if (lastText) lastText.textContent = `${char1}、${char2}（${pinyin}）`;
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
            selectedTiles = [];
            updateSelectedWords();
            initGame();
        };
    }
    regretPopup.style.display = 'block';
}
function playBubbleSound() {
    const audio = new Audio('bubble.mp3');
    audio.play();
}
initGame(); 