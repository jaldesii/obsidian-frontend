import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./CreateProfile.scss";

const CreateProfile = () => {
  const [name, setName] = useState("");
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    navigate("/chat", { state: { userName: name.trim() } });
  };

  return (
    <div className="create-profile">
      <div className="create-profile__container">
        <div className="create-profile__header">
          <h1 className="create-profile__title">Create Your Profile</h1>
          <p className="create-profile__subtitle">
            Enter your name to get started
          </p>
        </div>

        <form className="create-profile__form" onSubmit={handleSubmit}>
          <div className="create-profile__field">
            <label className="create-profile__label" htmlFor="name">
              Name
            </label>
            <input
              type="text"
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="create-profile__input"
              placeholder="Enter your name"
              required
            />
          </div>

          <button type="submit" className="create-profile__submit-btn">
            Create Profile
          </button>
        </form>
      </div>
    </div>
  );
};

export default CreateProfile;