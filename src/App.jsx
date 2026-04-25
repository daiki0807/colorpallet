import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Eraser, Search, X } from 'lucide-react';

const BASIC_COLORS = [
  { id: 'red', hex: '#EF4444', name: '赤' },
  { id: 'blue', hex: '#3B82F6', name: '青' },
  { id: 'yellow', hex: '#EAB308', name: '黄' },
  { id: 'green', hex: '#22C55E', name: '緑' },
  { id: 'white', hex: '#FFFFFF', name: '白' },
  { id: 'black', hex: '#1F2937', name: '黒' },
  { id: 'orange', hex: '#F97316', name: 'オレンジ' },
  { id: 'purple', hex: '#A855F7', name: '紫' },
  { id: 'pink', hex: '#EC4899', name: 'ピンク' },
  { id: 'lightblue', hex: '#06B6D4', name: '水色' },
  { id: 'brown', hex: '#8B4513', name: '茶色' },
  { id: 'yellowgreen', hex: '#84CC16', name: '黄緑' },
];

function hexToRgb(hex) {
  const c = hex.substring(1);
  return {
    r: parseInt(c.substring(0, 2), 16),
    g: parseInt(c.substring(2, 4), 16),
    b: parseInt(c.substring(4, 6), 16),
  };
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map(x => {
    const hex = Math.round(x).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function mixColors(comp1, comp2) {
  const newComp = { ...comp1 };
  for (const [hex, count] of Object.entries(comp2)) {
    newComp[hex] = (newComp[hex] || 0) + count;
  }
  
  let totalWeight = 0;
  let totalC = 0, totalM = 0, totalY = 0;
  let nonWhiteColorTypes = 0;
  let whiteWeight = 0;

  for (const [hex, count] of Object.entries(newComp)) {
    totalWeight += count;
    if (hex.toUpperCase() === '#FFFFFF') {
      whiteWeight += count;
    } else {
      nonWhiteColorTypes++;
    }

    const { r, g, b } = hexToRgb(hex);
    const c = 255 - r;
    const m = 255 - g;
    const y = 255 - b;

    totalC += c * count;
    totalM += m * count;
    totalY += y * count;
  }

  let avgC = totalC / totalWeight;
  let avgM = totalM / totalWeight;
  let avgY = totalY / totalWeight;

  const whiteRatio = whiteWeight / totalWeight;
  let baseDarkeningFactor = 1.0;
  if (nonWhiteColorTypes >= 4) {
    baseDarkeningFactor = 1.3;
  } else if (nonWhiteColorTypes === 3) {
    baseDarkeningFactor = 1.15;
  }

  const darkeningFactor = baseDarkeningFactor - (baseDarkeningFactor - 1.0) * whiteRatio;

  avgC = Math.min(255, avgC * darkeningFactor);
  avgM = Math.min(255, avgM * darkeningFactor);
  avgY = Math.min(255, avgY * darkeningFactor);

  const r = 255 - avgC;
  const g = 255 - avgM;
  const b = 255 - avgY;

  return {
    hex: rgbToHex(Math.max(0, r), Math.max(0, g), Math.max(0, b)),
    composition: newComp
  };
}

function getCombinationsWithReplacement(items, length) {
  if (length === 1) return items.map(i => [i]);
  const combos = [];
  for (let i = 0; i < items.length; i++) {
    const subCombos = getCombinationsWithReplacement(items.slice(i), length - 1);
    for (const subCombo of subCombos) {
      combos.push([items[i], ...subCombo]);
    }
  }
  return combos;
}

const precomputedRecipes = [];
function generateRecipes() {
  if (precomputedRecipes.length > 0) return;
  for (let len = 1; len <= 5; len++) {
    const combos = getCombinationsWithReplacement(BASIC_COLORS, len);
    for (const combo of combos) {
      const composition = {};
      for (const color of combo) {
        composition[color.hex] = (composition[color.hex] || 0) + 1;
      }
      const mixed = mixColors({}, composition);
      precomputedRecipes.push({
        colors: combo,
        composition: mixed.composition,
        resultHex: mixed.hex
      });
    }
  }
}

function colorDistance(hex1, hex2) {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  return Math.sqrt(
    Math.pow(rgb1.r - rgb2.r, 2) +
    Math.pow(rgb1.g - rgb2.g, 2) +
    Math.pow(rgb1.b - rgb2.b, 2)
  );
}

const DEFAULT_RADIUS = 40;
const MAX_RADIUS = 100;

export default function App() {
  const [blobs, setBlobs] = useState([]);
  const [draggingId, setDraggingId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [targetColor, setTargetColor] = useState('#8B4513');
  const canvasRef = useRef(null);
  
  useEffect(() => {
    generateRecipes();
  }, []);

  const handlePointerDown = (e, id) => {
    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    setDraggingId(id);
  };

  const handlePointerMove = (e, id) => {
    if (draggingId !== id) return;
    
    setBlobs(prev => prev.map(blob => {
      if (blob.id === id) {
        return { ...blob, x: blob.x + e.movementX, y: blob.y + e.movementY };
      }
      return blob;
    }));
  };

  const handlePointerUp = (e, id) => {
    if (draggingId !== id) return;
    e.target.releasePointerCapture(e.pointerId);
    setDraggingId(null);

    setBlobs(prev => {
      const draggedBlob = prev.find(b => b.id === id);
      if (!draggedBlob) return prev;

      let merged = false;
      let newBlobs = [...prev];

      for (let i = 0; i < prev.length; i++) {
        const targetBlob = prev[i];
        if (targetBlob.id === id) continue;

        const dx = draggedBlob.x - targetBlob.x;
        const dy = draggedBlob.y - targetBlob.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        const collisionThreshold = (draggedBlob.radius + targetBlob.radius) * 0.8;

        if (distance < collisionThreshold) {
          const mixed = mixColors(draggedBlob.composition, targetBlob.composition);
          
          const newRadius = Math.min(MAX_RADIUS, Math.sqrt(Math.pow(draggedBlob.radius, 2) + Math.pow(targetBlob.radius, 2)));
          
          const newBlob = {
            id: Date.now().toString(),
            color: mixed.hex,
            composition: mixed.composition,
            x: (draggedBlob.x + targetBlob.x) / 2,
            y: (draggedBlob.y + targetBlob.y) / 2,
            radius: newRadius
          };

          newBlobs = newBlobs.filter(b => b.id !== draggedBlob.id && b.id !== targetBlob.id);
          newBlobs.push(newBlob);
          merged = true;
          break;
        }
      }

      if (!merged) {
        newBlobs = prev;
      }
      
      return newBlobs;
    });
  };

  const addBlobFromPalette = (e, colorObj) => {
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const x = Math.random() * (canvasRect.width - DEFAULT_RADIUS * 2) + DEFAULT_RADIUS;
    const y = Math.random() * (canvasRect.height - DEFAULT_RADIUS * 2) + DEFAULT_RADIUS;
    
    const newBlob = {
      id: Date.now().toString() + Math.random(),
      color: colorObj.hex,
      composition: { [colorObj.hex]: 1 },
      x,
      y,
      radius: DEFAULT_RADIUS
    };
    setBlobs(prev => [...prev, newBlob]);
  };

  const clearCanvas = () => setBlobs([]);

  const nearestRecipes = useMemo(() => {
    if (!targetColor) return [];
    return [...precomputedRecipes]
      .map(recipe => ({
        ...recipe,
        distance: colorDistance(targetColor, recipe.resultHex)
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
  }, [targetColor]);

  return (
    <div className="flex flex-col h-screen bg-slate-50 overflow-hidden font-sans text-slate-800">
      <header className="bg-white shadow-md z-10 flex flex-col sm:flex-row items-center justify-between px-6 py-4 border-b border-slate-200">
        <div className="flex items-center space-x-4 mb-4 sm:mb-0">
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-pink-500 to-violet-500 mr-4">混色パレット</h1>
          <button onClick={clearCanvas} className="flex items-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full transition-colors text-sm font-medium shadow-sm">
            <Eraser className="w-4 h-4 mr-2" /> すべて消去
          </button>
          <button onClick={() => setIsModalOpen(true)} className="flex items-center px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-full transition-colors text-sm font-medium shadow-sm">
            <Search className="w-4 h-4 mr-2" /> 作り方を調べる
          </button>
        </div>
        <div className="flex flex-wrap gap-2 justify-center max-w-lg">
          {BASIC_COLORS.map(c => (
            <button
              key={c.id}
              className="w-10 h-10 rounded-full shadow-md border-2 border-white cursor-pointer hover:scale-110 active:scale-95 transition-transform"
              style={{ backgroundColor: c.hex }}
              onClick={(e) => addBlobFromPalette(e, c)}
              title={c.name}
            />
          ))}
        </div>
      </header>

      <main ref={canvasRef} className="flex-1 relative w-full h-full touch-none" style={{ backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
        {blobs.map(blob => (
          <div
            key={blob.id}
            onPointerDown={(e) => handlePointerDown(e, blob.id)}
            onPointerMove={(e) => handlePointerMove(e, blob.id)}
            onPointerUp={(e) => handlePointerUp(e, blob.id)}
            onPointerCancel={(e) => handlePointerUp(e, blob.id)}
            className="absolute rounded-full shadow-lg border border-white cursor-grab active:cursor-grabbing flex items-center justify-center transition-transform duration-200"
            style={{
              backgroundColor: blob.color,
              width: blob.radius * 2,
              height: blob.radius * 2,
              left: blob.x - blob.radius,
              top: blob.y - blob.radius,
              transform: draggingId === blob.id ? 'scale(1.15)' : 'scale(1)',
              zIndex: draggingId === blob.id ? 10 : 1,
              boxShadow: draggingId === blob.id ? '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' : 'inset 0 2px 4px 0 rgba(255, 255, 255, 0.3), 0 4px 6px -1px rgba(0, 0, 0, 0.1)',
            }}
          />
        ))}
        {blobs.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-slate-400 pointer-events-none">
            <p className="text-lg font-medium text-center">上のパレットから色を選んでね。<br/>色玉をドラッグして重ねると色が混ざるよ！</p>
          </div>
        )}
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setIsModalOpen(false)}>
          <div className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-md overflow-hidden relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors">
              <X className="w-6 h-6" />
            </button>
            <h2 className="text-2xl font-bold mb-6 text-slate-800">色の作り方を調べる</h2>
            
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">作りたい色を選んでね</label>
              <div className="flex items-center space-x-4">
                <input 
                  type="color" 
                  value={targetColor} 
                  onChange={(e) => setTargetColor(e.target.value)}
                  className="w-14 h-14 rounded-lg cursor-pointer border-0 p-0 shadow-inner"
                />
                <div className="flex-1 text-slate-600 font-mono bg-slate-100 px-3 py-2 rounded-lg text-center">
                  {targetColor.toUpperCase()}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-500 mb-3 uppercase tracking-wider">おすすめのレシピ</h3>
              <div className="space-y-4">
                {nearestRecipes.map((recipe, idx) => (
                  <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center shadow-sm">
                    <div 
                      className="w-16 h-16 rounded-full shadow-md border-2 border-white flex-shrink-0" 
                      style={{ backgroundColor: recipe.resultHex }}
                    />
                    <div className="ml-4 flex-1">
                      <div className="flex flex-wrap gap-2 mb-2">
                        {Object.entries(recipe.composition).map(([hex, count]) => {
                          const basicColor = BASIC_COLORS.find(c => c.hex.toLowerCase() === hex.toLowerCase());
                          return (
                            <div key={hex} className="flex items-center bg-white px-2 py-1 rounded-md shadow-sm border border-slate-100 text-xs font-medium">
                              <span className="w-3 h-3 rounded-full mr-1 border border-slate-200" style={{ backgroundColor: hex }}></span>
                              {basicColor?.name} × {count}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
