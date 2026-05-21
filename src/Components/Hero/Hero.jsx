import React from "react";
import { useNavigate } from "react-router-dom";
import "./Hero.scss";

const Hero = () => {
  const navigate = useNavigate();

  const handleGetStarted = () => {
    navigate("/create-profile");
  };

  return (
    <div className="hero">
      <div className="hero__content">
        <h1 className="hero__title">OBSIDIAN</h1>

        <p className="hero__subtitle">
          Welcome to Obsidian Chat. Connect instantly, start conversations, and
          experience real-time peer-to-peer chatting.
        </p>

        <button className="hero__btn" onClick={handleGetStarted}>
          Get Started
        </button>
      </div>
    </div>
  );
};

export default Hero;