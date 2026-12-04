import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './VintageButton.css';

const VintageButton = ({ to, onClick, children, type = 'button', className = '' }) => {
  const ref = useRef(null);
  const [stretched, setStretched] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const label = el.querySelector('.vintage-btn__label');

    const check = () => {
      if (!label) return;
      const cs = getComputedStyle(el);
      const natural =
        label.offsetWidth +
        parseFloat(cs.paddingLeft) +
        parseFloat(cs.paddingRight) +
        parseFloat(cs.borderLeftWidth) +
        parseFloat(cs.borderRightWidth);
      setStretched(el.offsetWidth > natural + 24);
    };

    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (label) ro.observe(label);
    return () => ro.disconnect();
  }, [children]);

  const classes = `vintage-btn${stretched ? ' vintage-btn--stretched' : ''} ${className}`.trim();

  const content = (
    <>
      <span className="vintage-btn__wave vintage-btn__wave--gold" aria-hidden="true" />
      <span className="vintage-btn__wave vintage-btn__wave--cream" aria-hidden="true" />
      <span className="vintage-btn__label">{children}</span>
    </>
  );

  if (to) {
    return (
      <Link ref={ref} to={to} className={classes}>
        {content}
      </Link>
    );
  }

  return (
    <button ref={ref} type={type} className={classes} onClick={onClick}>
      {content}
    </button>
  );
};

export default VintageButton;