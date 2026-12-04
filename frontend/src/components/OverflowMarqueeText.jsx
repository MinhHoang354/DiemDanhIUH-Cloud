import { useEffect, useRef, useState } from 'react';

export default function OverflowMarqueeText({ text = '', className = '' }) {
  const boxRef = useRef(null);
  const textRef = useRef(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const measure = () => {
      const clientWidth = boxRef.current?.clientWidth || 0;
      const scrollWidth = textRef.current?.scrollWidth || 0;
      setIsOverflowing(scrollWidth > clientWidth);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (observer && boxRef.current) observer.observe(boxRef.current);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [text]);

  return (
    <div
      ref={boxRef}
      className={`overflow-marquee ${isOverflowing ? 'is-overflowing' : ''} ${className}`.trim()}
      title={text}
    >
      <span ref={textRef} className="overflow-marquee__text">{text}</span>
    </div>
  );
}
