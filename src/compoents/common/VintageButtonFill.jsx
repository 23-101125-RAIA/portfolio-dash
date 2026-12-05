import React from 'react';
import { Link } from 'react-router-dom';
import './VintageButtonFill.css';

const VintageButtonFill = ({ to, href, onClick, children, type = 'button', className = '', ...rest }) => {
  const classes = `vintage-btn-fill ${className}`.trim();

  const content = (
    <>
      <span className="vintage-btn-fill__rise vintage-btn-fill__rise--dark" aria-hidden="true" />
      <span className="vintage-btn-fill__rise vintage-btn-fill__rise--cream" aria-hidden="true" />
      <span className="vintage-btn-fill__label">{children}</span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button type={type} className={classes} onClick={onClick} {...rest}>
      {content}
    </button>
  );
};

export default VintageButtonFill;