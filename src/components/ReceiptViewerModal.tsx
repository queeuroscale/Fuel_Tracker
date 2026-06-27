import React, { useState, useEffect, useRef } from 'react';
import { X, ZoomIn, ZoomOut, RotateCw, Download, FileText, Minimize2 } from 'lucide-react';

interface ReceiptViewerModalProps {
  receiptUrl: string;
  referenceNumber: string;
  onClose: () => void;
}

export default function ReceiptViewerModal({ receiptUrl, referenceNumber, onClose }: ReceiptViewerModalProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  
  // Touch gesture ref states
  const dragStart = useRef({ x: 0, y: 0 });
  const initialTouchDistance = useRef<number | null>(null);
  const initialScale = useRef<number>(1);
  const imgRef = useRef<HTMLImageElement>(null);

  // Keyboard navigation for closing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Handle zooming controls
  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.25, 4));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.25, 0.5));
  const handleRotate = () => setRotation(prev => (prev + 90) % 360);
  const handleReset = () => {
    setScale(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });
  };

  // Mouse drag-to-pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    setIsDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  // Touch handlers for mobile pinch-to-zoom & pan
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      // Single finger drag/pan
      const touch = e.touches[0];
      dragStart.current = { x: touch.clientX - position.x, y: touch.clientY - position.y };
      setIsDragging(true);
    } else if (e.touches.length === 2) {
      // Two finger pinch start
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const dist = Math.hypot(touch1.clientX - touch2.clientX, touch1.clientY - touch2.clientY);
      initialTouchDistance.current = dist;
      initialScale.current = scale;
      setIsDragging(false); // Disable panning while pinching
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging && scale > 1) {
      const touch = e.touches[0];
      setPosition({
        x: touch.clientX - dragStart.current.x,
        y: touch.clientY - dragStart.current.y
      });
    } else if (e.touches.length === 2 && initialTouchDistance.current !== null) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const dist = Math.hypot(touch1.clientX - touch2.clientX, touch1.clientY - touch2.clientY);
      
      const factor = dist / initialTouchDistance.current;
      const newScale = Math.min(Math.max(initialScale.current * factor, 0.5), 4);
      setScale(newScale);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    initialTouchDistance.current = null;
  };

  const isPdf = receiptUrl.startsWith('data:application/pdf') || receiptUrl.toLowerCase().includes('.pdf');

  return (
    <div className="fixed inset-0 bg-black/95 z-50 flex flex-col justify-between select-none animate-fade-in" id="receipt-fullscreen-container">
      
      {/* Top Header Controls bar */}
      <div className="w-full bg-slate-900/80 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-slate-800 z-10">
        <div>
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest font-mono">Receipt Viewer</h4>
          <p className="text-sm font-bold text-white font-mono truncate max-w-[180px] md:max-w-xs">{referenceNumber}</p>
        </div>
        
        <div className="flex items-center space-x-1.5">
          {!isPdf && (
            <>
              <button 
                onClick={handleRotate} 
                className="p-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors cursor-pointer"
                title="Rotate 90°"
              >
                <RotateCw className="w-4.5 h-4.5" />
              </button>
              <button 
                onClick={handleZoomOut} 
                disabled={scale <= 0.5}
                className="p-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4.5 h-4.5" />
              </button>
              <button 
                onClick={handleZoomIn} 
                disabled={scale >= 4}
                className="p-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4.5 h-4.5" />
              </button>
              {(scale !== 1 || rotation !== 0 || position.x !== 0 || position.y !== 0) && (
                <button 
                  onClick={handleReset} 
                  className="p-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors cursor-pointer"
                  title="Reset view"
                >
                  <Minimize2 className="w-4.5 h-4.5 text-blue-400" />
                </button>
              )}
            </>
          )}

          <a 
            href={receiptUrl}
            download={`${referenceNumber}-receipt.${isPdf ? 'pdf' : 'jpg'}`}
            className="p-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Download original receipt file"
          >
            <Download className="w-4.5 h-4.5" />
          </a>

          <button 
            onClick={onClose}
            className="p-2 text-rose-400 hover:bg-rose-950/40 rounded-lg transition-all ml-1 cursor-pointer"
            title="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Image Stage view */}
      <div 
        className="flex-1 overflow-hidden flex items-center justify-center relative touch-none cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {isPdf ? (
          <div className="flex flex-col items-center p-8 bg-slate-900 border border-slate-800 rounded-3xl max-w-sm text-center mx-4 space-y-4 shadow-xl">
            <div className="w-16 h-16 bg-rose-950/40 border border-rose-900 rounded-2xl flex items-center justify-center text-rose-500">
              <FileText className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <h5 className="font-bold text-white text-sm">PDF Receipt Document</h5>
              <p className="text-[11px] text-slate-400">PDFs cannot be displayed inside the touch canvas on some mobile devices.</p>
            </div>
            <a 
              href={receiptUrl}
              download={`${referenceNumber}-receipt.pdf`}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl text-xs transition-colors flex items-center justify-center space-x-2"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF File</span>
            </a>
          </div>
        ) : (
          <div 
            className="transition-transform duration-75 ease-out select-none"
            style={{
              transform: `translate(${position.x}px, ${position.y}px) scale(${scale}) rotate(${rotation}deg)`,
            }}
          >
            <img 
              ref={imgRef}
              src={receiptUrl} 
              alt={`Receipt: ${referenceNumber}`} 
              className="max-w-[90vw] max-h-[75vh] object-contain pointer-events-none rounded-xl shadow-2xl"
              draggable={false}
            />
          </div>
        )}

        {/* Floating Mobile instructions */}
        {!isPdf && (
          <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-slate-900/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-800 text-[10px] text-slate-400 font-medium pointer-events-none tracking-wide uppercase shadow-lg">
            {scale > 1 ? 'Drag to pan • Pinch to zoom out' : 'Pinch screen to zoom receipt • Rotate enabled'}
          </div>
        )}
      </div>

      {/* Bottom info section */}
      <div className="w-full bg-slate-950/90 text-center py-2.5 border-t border-slate-900 text-[10px] text-slate-500 font-mono">
        TOUCH ENABLED • MULTI-TOUCH PINCH TO ZOOM SUPPORT
      </div>
    </div>
  );
}
