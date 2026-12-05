import React from 'react';
import styles from './Header.module.css';
import logo from '../assets/Reverie.svg';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getUserIdFromToken } from '../auth/tokenStorage';

const Header: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = params.get('q') ?? '';
  const handleProfile = () => navigate(`/profile/${getUserIdFromToken()}`);
  const handleLogoClick = () => navigate('/feed');

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    const value = e.currentTarget.value.trim();
    navigate(value ? `/search?q=${encodeURIComponent(value)}` : '/feed');
  };

  return (
    <header className={styles.collectionHeader}>
      <div className={styles.header_container}>
        <button onClick={handleLogoClick} className={styles.logoButton} aria-label="На главную">
          <img src={logo} alt="Reverie" className={styles.rev_logo} />
        </button>

        <input
          className={styles.search_input}
          key={query}
          defaultValue={query}
          type="search"
          maxLength={150}
          aria-label="Поиск пинов"
          placeholder="Поиск пинов…"
          onKeyDown={handleSearchKeyDown}
        />
        <button onClick={handleProfile} className={styles.profileBtn}></button>
      </div>
    </header>
  );
};

export default Header;
