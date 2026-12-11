import Header from "./components/Header";
import ListenPage from "./components/ListenPage";
import WavePage from "./components/WavePage";
import TopPage from "./components/TopPage";
import ProfilePage from "./components/ProfilePage";
import AlbumPage from "./components/AlbumPage";
import TrackPage from "./components/TrackPage";
import BottomNavigation from "./components/BottomNavigation";
import OverlayLayer from "./components/OverlayLayer";

export default function App() {
  return (
    <>
      <div className="app">
        <Header />
        <main>
          <ListenPage />
          <WavePage />
          <TopPage />
          <ProfilePage />
          <AlbumPage />
          <TrackPage />
        </main>
      </div>
      <BottomNavigation />
      <OverlayLayer />
    </>
  );
}
