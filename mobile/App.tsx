import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform,
  Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioPlayer, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as SecureStore from 'expo-secure-store';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import * as LiveActivity from 'expo-live-activity';
import UnheardNowPlaying from './modules/unheard-now-playing/src/UnheardNowPlayingModule';

type Track = {
  id: string; artist_id: string; title: string; artist_name: string; feat?: string | null;
  genre?: string | null; description?: string | null; audio_path: string; cover_path?: string | null;
  mime_type?: string | null; created_at?: string; average_score?: number | null; rating_count?: number | null;
  cover_url?: string | null; audio_signed_url?: string | null;
};
type Profile = { id: string; username?: string; handle?: string; avatar_url?: string | null; iq?: number; roles?: string[] };
type Tab = 'discover' | 'top' | 'favorites' | 'profile';

const API_BASE = process.env.EXPO_PUBLIC_UNHEARD_API_URL || 'https://unheard-wcgs.onrender.com';
const palette = { bg: '#09090d', panel: '#121218', panel2: '#191820', line: 'rgba(255,255,255,0.09)', text: '#f5f1f7', muted: '#918a9a', pink: '#df4c91', pink2: '#a82e72' };
let supabaseSingleton: SupabaseClient | null = null;

async function getSupabase() {
  if (supabaseSingleton) return supabaseSingleton;
  const response = await fetch(`${API_BASE}/api/config`);
  if (!response.ok) throw new Error(`UNHEARD server configuration unavailable (${response.status})`);
  const config = await response.json();
  if (!config.supabaseUrl || !config.supabasePublishableKey) throw new Error('Supabase public configuration is missing on the server.');
  const storage = {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
  };
  supabaseSingleton = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return supabaseSingleton;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export default function App() {
  const player = useAudioPlayer(null, { updateInterval: 500, keepAudioSessionActive: true }) as AudioPlayer;
  const playback = useAudioPlayerStatus(player);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('discover');
  const [current, setCurrent] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [listenSeconds, setListenSeconds] = useState(0);
  const [ratingValues, setRatingValues] = useState([10, 10, 10, 10, 10]);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingMessage, setRatingMessage] = useState('');
  const lastPlaybackTime = useRef(0);
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const queueRef = useRef<Track[]>([]);
  const currentRef = useRef<Track | null>(null);
  const likedRef = useRef(false);
  const liveActivityId = useRef<string | void | undefined>(undefined);

  const loadCatalog = useCallback(async (client: SupabaseClient) => {
    const { data, error } = await client.from('tracks')
      .select('id,artist_id,title,artist_name,feat,genre,description,audio_path,cover_path,mime_type,created_at,average_score,rating_count')
      .eq('status', 'approved').not('audio_path', 'is', null)
      .order('created_at', { ascending: false }).limit(150);
    if (error) throw error;
    const rows = (data || []) as Track[];
    const paths = [...new Set(rows.flatMap((row) => [row.cover_path, row.audio_path]).filter(Boolean) as string[])];
    const signed = paths.length ? await client.storage.from('track-files').createSignedUrls(paths, 3600) : { data: [] as any[] };
    const urlMap = new Map((signed.data || []).map((item: any) => [item.path, item.signedUrl]));
    setTracks(rows.map((row) => ({
      ...row,
      cover_url: row.cover_path ? (urlMap.get(row.cover_path) as string | undefined) || null : null,
      audio_signed_url: (urlMap.get(row.audio_path) as string | undefined) || null,
    })).filter((row) => !!row.audio_signed_url));
  }, []);

  const loadUserData = useCallback(async (client: SupabaseClient, activeUser: User | null) => {
    setUser(activeUser);
    if (!activeUser) { setProfile(null); setFavorites([]); return; }
    const [{ data: p }, { data: f }] = await Promise.all([
      client.from('profiles').select('id,username,handle,avatar_url,iq,roles').eq('id', activeUser.id).maybeSingle(),
      client.from('track_favorites').select('track_id').eq('user_id', activeUser.id),
    ]);
    setProfile(p as Profile | null);
    setFavorites((f || []).map((row: any) => row.track_id));
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
        const client = await getSupabase();
        if (!mounted) return;
        setSupabase(client);
        const { data: { session } } = await client.auth.getSession();
        await Promise.all([loadCatalog(client), loadUserData(client, session?.user || null)]);
        client.auth.onAuthStateChange((_event, sessionNow) => {
          void loadUserData(client, sessionNow?.user || null).catch((error) => console.warn('UNHEARD auth refresh', error));
        });
      } catch (error: any) {
        if (mounted) setMessage(error?.message || 'Could not connect to UNHEARD.');
      } finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [loadCatalog, loadUserData]);

  useEffect(() => {
    if (!current || !playback.isLoaded) return;
    player.setActiveForLockScreen(true, {
      title: current.title,
      artist: current.artist_name + (current.feat ? ` feat. ${current.feat}` : ''),
      albumTitle: 'UNHEARD',
      artworkUrl: current.cover_url || undefined,
    }, { showNextTrack: queueRef.current.length > 1, showPreviousTrack: queueRef.current.length > 1, showSeekForward: true, showSeekBackward: true });
  }, [current, playback.isLoaded, player]);

  const liveProgressBucket = Math.floor(playback.currentTime / 5);
  useEffect(() => {
    if (!current || Platform.OS !== 'ios') return;
    const state = { title: current.title, subtitle: current.artist_name, progressBar: { progress: playback.duration > 0 ? Math.min(1, playback.currentTime / playback.duration) : 0 } };
    if (liveActivityId.current) LiveActivity.updateActivity(liveActivityId.current, state);
    else liveActivityId.current = LiveActivity.startActivity(state, { backgroundColor: '#17121d', titleColor: '#ffffff', subtitleColor: '#c4b8c6', progressViewTint: '#df4c91', deepLinkUrl: 'unheard://player' });
  }, [current, liveProgressBucket, playback.duration]);

  useEffect(() => {
    if (!current) return;
    const now = Number(playback.currentTime || 0);
    const previous = lastPlaybackTime.current;
    if (playback.playing && now > previous && now - previous < 2) {
      setListenSeconds((value) => value + now - previous);
    }
    lastPlaybackTime.current = now;
  }, [playback.currentTime, playback.playing, current?.id]);

  useEffect(() => {
    setListenSeconds(0); lastPlaybackTime.current = 0; setRatingMessage(''); setRatingValues([10, 10, 10, 10, 10]);
    if (!supabase || !user || !current) return;
    let active = true;
    void supabase.from('track_ratings').select('rhymes,structure,style,charisma,atmosphere').eq('track_id', current.id).eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (active && data) setRatingValues([data.rhymes, data.structure, data.style, data.charisma, data.atmosphere]);
    });
    return () => { active = false; };
  }, [current?.id, user?.id, supabase]);

  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { currentRef.current = current; }, [current]);
  useEffect(() => { likedRef.current = !!current && favorites.includes(current.id); }, [current, favorites]);

  const playTrack = useCallback(async (track: Track, list: Track[]) => {
    if (!track.audio_signed_url) { Alert.alert('UNHEARD', 'Audio is not available for this release.'); return; }
    const nextQueue = list.length ? list : [track];
    const index = Math.max(0, nextQueue.findIndex((item) => item.id === track.id));
    setQueue(nextQueue); queueRef.current = nextQueue;
    setCurrent(track); currentRef.current = track;
    setPlayerExpanded(true);
    try {
      player.replace({ uri: track.audio_signed_url, name: track.title });
      player.play();
      player.setActiveForLockScreen(true, {
        title: track.title, artist: track.artist_name + (track.feat ? ` feat. ${track.feat}` : ''),
        albumTitle: 'UNHEARD', artworkUrl: track.cover_url || undefined,
      }, { showNextTrack: nextQueue.length > 1, showPreviousTrack: nextQueue.length > 1, showSeekForward: true, showSeekBackward: true });
    } catch (error: any) { Alert.alert('Playback error', error?.message || 'Could not start playback.'); }
  }, [player]);

  const moveQueue = useCallback((direction: number) => {
    const items = queueRef.current;
    const active = currentRef.current;
    if (!items.length || !active) return;
    const index = items.findIndex((item) => item.id === active.id);
    const next = items[index + direction];
    if (next) void playTrack(next, items);
  }, [playTrack]);

  const toggleFavorite = useCallback(async (track: Track) => {
    if (!supabase || !user) { setAuthOpen(true); return; }
    const isLiked = favorites.includes(track.id);
    setFavorites((old) => isLiked ? old.filter((id) => id !== track.id) : [...old, track.id]);
    const result = isLiked
      ? await supabase.from('track_favorites').delete().eq('user_id', user.id).eq('track_id', track.id)
      : await supabase.from('track_favorites').insert({ user_id: user.id, track_id: track.id });
    if (result.error) {
      setFavorites((old) => isLiked ? [...old, track.id] : old.filter((id) => id !== track.id));
      Alert.alert('Favorites', result.error.message);
    }
  }, [supabase, user, favorites]);

  const authenticate = async () => {
    if (!supabase) return;
    if (!email.trim() || !password) { setMessage('Enter your email and password.'); return; }
    setBusy(true); setMessage('');
    if (authMode === 'signin') {
      const { data, error } = await supabase.functions.invoke('sign-in-by-identifier', { body: { identifier: email.trim(), password } });
      if (error || !data?.access_token || !data?.refresh_token) {
        setBusy(false); setMessage(data?.error || error?.message || 'Invalid login or password.'); return;
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      setBusy(false);
      if (sessionError) { setMessage(sessionError.message); return; }
      await loadUserData(supabase, sessionData.user);
    } else {
      const result = await supabase.auth.signUp({ email: email.trim(), password });
      setBusy(false);
      if (result.error) { setMessage(result.error.message); return; }
      if (!result.data.session) { setMessage('Account created. Confirm your email, then sign in.'); return; }
      await loadUserData(supabase, result.data.user);
    }
    setAuthOpen(false); setPassword(''); setMessage('');
  };

  const saveRating = async () => {
    if (!supabase || !user || !current) { setAuthOpen(true); return; }
    if (listenSeconds < 30) { setRatingMessage('Listen to at least 30 seconds before rating.'); return; }
    setRatingBusy(true); setRatingMessage('');
    const [rhymes, structure, style, charisma, atmosphere] = ratingValues;
    const { error } = await supabase.from('track_ratings').upsert({ track_id: current.id, user_id: user.id, rhymes, structure, style, charisma, atmosphere }, { onConflict: 'track_id,user_id' });
    setRatingBusy(false);
    if (error) { setRatingMessage(error.message); return; }
    setRatingMessage('Rating saved.');
    await loadCatalog(supabase);
  };

  const signOut = async () => { if (!supabase) return; await supabase.auth.signOut(); setTab('discover'); };

  const visibleTracks = useMemo(() => {
    let result = tracks;
    if (tab === 'favorites') result = tracks.filter((track) => favorites.includes(track.id));
    if (tab === 'top') result = [...tracks].sort((a, b) => Number(b.average_score || 0) - Number(a.average_score || 0));
    const q = search.trim().toLowerCase();
    if (q) result = result.filter((track) => `${track.title} ${track.artist_name} ${track.genre || ''}`.toLowerCase().includes(q));
    return result;
  }, [tracks, tab, favorites, search]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !current) return;
    UnheardNowPlaying.setLiked(favorites.includes(current.id));
  }, [current, favorites]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const subscriptions = [
      UnheardNowPlaying.addListener('onLikeCommand', ({ isLiked }) => {
        const active = currentRef.current;
        if (!active || likedRef.current === isLiked) return;
        void toggleFavorite(active);
      }),
      UnheardNowPlaying.addListener('onNextCommand', () => moveQueue(1)),
      UnheardNowPlaying.addListener('onPreviousCommand', () => moveQueue(-1)),
      UnheardNowPlaying.addListener('onPlayCommand', () => player.play()),
      UnheardNowPlaying.addListener('onPauseCommand', () => player.pause()),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [toggleFavorite, moveQueue, player]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const index = queue.findIndex((track) => track.id === current?.id);
    UnheardNowPlaying.setQueueControls(index > 0, index >= 0 && index < queue.length - 1);
  }, [queue, current]);

  const togglePlayback = () => playback.playing ? player.pause() : player.play();
  const seek = async (value: number) => { try { await player.seekTo(value); } catch {} };

  const TrackCard = ({ item, index }: { item: Track; index: number }) => {
    const liked = favorites.includes(item.id);
    return <Pressable onPress={() => void playTrack(item, visibleTracks)} style={({ pressed }) => [styles.trackCard, pressed && { opacity: 0.82, transform: [{ scale: 0.985 }] }]}>
      <View style={styles.coverWrap}>
        {item.cover_url ? <Image source={{ uri: item.cover_url }} style={styles.cover} contentFit="cover" transition={180} /> : <LinearGradient colors={['#3c1730', '#15121d']} style={styles.cover}><Text style={styles.coverMark}>U</Text></LinearGradient>}
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.68)']} style={styles.coverShade} />
        <View style={styles.score}><Text style={styles.scoreValue}>{Number(item.average_score || 0).toFixed(1)}</Text><Text style={styles.scoreLabel}>SCORE</Text></View>
        <View style={styles.coverBottom}><Text numberOfLines={1} style={styles.trackTitle}>{item.title}</Text><Text numberOfLines={1} style={styles.artist}>{item.artist_name}{item.feat ? ` feat. ${item.feat}` : ''}</Text></View>
        <Pressable hitSlop={12} onPress={(event) => { event.stopPropagation(); void toggleFavorite(item); }} style={styles.heart}><Text style={[styles.heartText, liked && styles.heartActive]}>{liked ? '♥' : '♡'}</Text></Pressable>
      </View>
      <View style={styles.trackMeta}><Text style={styles.genre}>{item.genre || 'Independent release'}</Text><Text style={styles.ratings}>{item.rating_count || 0} ratings</Text></View>
    </Pressable>;
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <StatusBar barStyle="light-content" />
    <LinearGradient colors={['#160c17', palette.bg, palette.bg]} style={StyleSheet.absoluteFill} />
    <View style={styles.header}>
      <View><Text style={styles.wordmark}>UNHEARD</Text><Text style={styles.tagline}>MUSIC THAT HASN'T BEEN HEARD.</Text></View>
      <Pressable onPress={() => user ? setTab('profile') : setAuthOpen(true)} style={styles.accountButton}>
        {profile?.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={styles.avatarSmall} /> : <Text style={styles.accountGlyph}>{user ? (profile?.username?.[0] || 'U').toUpperCase() : '↗'}</Text>}
      </Pressable>
    </View>

    <View style={styles.tabs}>
      {([['discover', 'Discover'], ['top', 'Top'], ['favorites', 'Favorites'], ['profile', 'Profile']] as [Tab, string][]).map(([key, label]) => <Pressable key={key} onPress={() => key === 'profile' && !user ? setAuthOpen(true) : setTab(key)} style={[styles.tab, tab === key && styles.tabActive]}><Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text></Pressable>)}
    </View>

    {tab === 'profile' ? <ScrollView contentContainerStyle={styles.profileContent}>
      <View style={styles.profileCard}><View style={styles.profileAvatar}>{profile?.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={styles.profileAvatarImage} /> : <Text style={styles.profileAvatarLetter}>{(profile?.username?.[0] || 'U').toUpperCase()}</Text>}</View><Text style={styles.profileName}>{profile?.username || 'UNHEARD listener'}</Text><Text style={styles.profileHandle}>@{profile?.handle || 'listener'}</Text><View style={styles.iqPill}><Text style={styles.iqText}>{profile?.iq || 0} IQ</Text></View>{user ? <Pressable onPress={() => void signOut()} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Sign out</Text></Pressable> : <Pressable onPress={() => setAuthOpen(true)} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Sign in</Text></Pressable>}</View>
      <Text style={styles.sectionTitle}>Your favorites</Text><Text style={styles.mutedText}>{favorites.length} saved tracks</Text>
    </ScrollView> : <>
      <View style={styles.heading}><View><Text style={styles.eyebrow}>{tab === 'favorites' ? 'YOUR COLLECTION' : tab === 'top' ? 'COMMUNITY RANKING' : 'INDEPENDENT MUSIC'}</Text><Text style={styles.headingTitle}>{tab === 'favorites' ? 'Favorites' : tab === 'top' ? 'Top releases' : 'Discover'}</Text></View><Text style={styles.releaseCount}>{visibleTracks.length} TRACKS</Text></View>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search tracks, artists, genres…" placeholderTextColor="#77717e" style={styles.search} autoCapitalize="none" />
      {loading ? <View style={styles.center}><ActivityIndicator color={palette.pink} size="large" /><Text style={styles.mutedText}>Loading the community…</Text></View> : <FlatList data={visibleTracks} keyExtractor={(item) => item.id} numColumns={2} columnWrapperStyle={styles.gridRow} contentContainerStyle={styles.grid} renderItem={({ item, index }) => <TrackCard item={item} index={index} />} ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>{message ? 'Connection issue' : 'Nothing here yet'}</Text><Text style={styles.mutedText}>{message || (tab === 'favorites' ? 'Tracks you save will appear here.' : 'New releases from independent artists will appear here.')}</Text><Pressable onPress={() => { setLoading(true); if (supabase) void loadCatalog(supabase).finally(() => setLoading(false)); }} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>} />}
    </>}

    {current && <Pressable onPress={() => setPlayerExpanded(true)} style={styles.miniPlayer}>
      {current.cover_url ? <Image source={{ uri: current.cover_url }} style={styles.miniCover} /> : <View style={styles.miniCoverFallback}><Text style={styles.coverMarkSmall}>U</Text></View>}
      <View style={styles.miniInfo}><Text numberOfLines={1} style={styles.miniTitle}>{current.title}</Text><Text numberOfLines={1} style={styles.miniArtist}>{current.artist_name}</Text></View>
      <Pressable onPress={(e) => { e.stopPropagation(); togglePlayback(); }} style={styles.miniPlay}><Text style={styles.miniPlayText}>{playback.playing ? 'Ⅱ' : '▶'}</Text></Pressable>
      <Pressable onPress={(e) => { e.stopPropagation(); void toggleFavorite(current); }} style={styles.miniHeart}><Text style={[styles.heartText, favorites.includes(current.id) && styles.heartActive]}>{favorites.includes(current.id) ? '♥' : '♡'}</Text></Pressable>
    </Pressable>}

    <Modal visible={playerExpanded && !!current} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPlayerExpanded(false)}>
      {current && <View style={styles.playerScreen}><LinearGradient colors={['#35172d', '#17121d', '#09090d']} style={StyleSheet.absoluteFill} /><View style={styles.playerTop}><Pressable onPress={() => setPlayerExpanded(false)} style={styles.closePlayer}><Text style={styles.closePlayerText}>⌄</Text></Pressable><Text style={styles.playerOverline}>NOW PLAYING</Text><View style={{ width: 42 }} /></View>
        {current.cover_url ? <Image source={{ uri: current.cover_url }} style={styles.playerArtwork} contentFit="cover" /> : <View style={[styles.playerArtwork, styles.playerArtworkFallback]}><Text style={styles.coverMark}>U</Text></View>}
        <View style={styles.playerDetails}><View style={{ flex: 1 }}><Text numberOfLines={2} style={styles.playerTitle}>{current.title}</Text><Text style={styles.playerArtist}>{current.artist_name}{current.feat ? ` feat. ${current.feat}` : ''}</Text></View><Pressable onPress={() => void toggleFavorite(current)}><Text style={[styles.playerHeart, favorites.includes(current.id) && styles.heartActive]}>{favorites.includes(current.id) ? '♥' : '♡'}</Text></Pressable></View>
        <View style={styles.progressBlock}><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${playback.duration > 0 ? Math.min(100, playback.currentTime / playback.duration * 100) : 0}%` }]} /></View><View style={styles.timeRow}><Text style={styles.timeText}>{formatTime(playback.currentTime)}</Text><Text style={styles.timeText}>{formatTime(playback.duration)}</Text></View></View>
        <View style={styles.controls}><Pressable onPress={() => moveQueue(-1)} style={styles.skipButton}><Text style={styles.skipText}>|◀</Text></Pressable><Pressable onPress={togglePlayback} style={styles.bigPlay}><Text style={styles.bigPlayText}>{playback.playing ? 'Ⅱ' : '▶'}</Text></Pressable><Pressable onPress={() => moveQueue(1)} style={styles.skipButton}><Text style={styles.skipText}>▶|</Text></Pressable></View>
        <View style={styles.ratingPanel}>
          <View style={styles.ratingHeader}><Text style={styles.ratingTitle}>RATE THIS TRACK</Text><Text style={styles.ratingUnlock}>{Math.min(30, Math.floor(listenSeconds))}/30 SEC</Text></View>
          {(['Rhymes', 'Structure', 'Style', 'Charisma', 'Atmosphere'] as const).map((label, index) => <View key={label} style={styles.ratingRow}><Text style={styles.ratingLabel}>{label}</Text><Pressable onPress={() => setRatingValues((values) => values.map((value, i) => i === index ? Math.max(0, value - 1) : value))} style={styles.ratingStep}><Text style={styles.ratingStepText}>−</Text></Pressable><Text style={styles.ratingValue}>{ratingValues[index]}</Text><Pressable onPress={() => setRatingValues((values) => values.map((value, i) => i === index ? Math.min(20, value + 1) : value))} style={styles.ratingStep}><Text style={styles.ratingStepText}>+</Text></Pressable></View>)}
          <Pressable disabled={ratingBusy || listenSeconds < 30} onPress={() => void saveRating()} style={[styles.rateButton, (ratingBusy || listenSeconds < 30) && { opacity: 0.42 }]}>{ratingBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Save rating · {ratingValues.reduce((a, b) => a + b, 0)}/100</Text>}</Pressable>
          {!!ratingMessage && <Text style={styles.ratingMessage}>{ratingMessage}</Text>}
        </View>
        <Text style={styles.playerFoot}>Playing from UNHEARD</Text>
      </View>}
    </Modal>

    <Modal visible={authOpen} transparent animationType="fade" onRequestClose={() => setAuthOpen(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}><View style={styles.authCard}><Pressable onPress={() => setAuthOpen(false)} style={styles.authClose}><Text style={styles.authCloseText}>×</Text></Pressable><Text style={styles.authBrand}>UNHEARD</Text><Text style={styles.authTitle}>{authMode === 'signin' ? 'Welcome back' : 'Create your account'}</Text><Text style={styles.authSubtitle}>Your place in independent music.</Text><TextInput value={email} onChangeText={setEmail} placeholder={authMode === 'signin' ? 'Email or @ID' : 'Email'} placeholderTextColor="#77717e" keyboardType="email-address" autoCapitalize="none" style={styles.authInput} /><TextInput value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor="#77717e" secureTextEntry style={styles.authInput} />{!!message && <Text style={styles.authMessage}>{message}</Text>}<Pressable disabled={busy} onPress={() => void authenticate()} style={[styles.primaryButton, busy && { opacity: 0.6 }]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>{authMode === 'signin' ? 'Sign in' : 'Create account'}</Text>}</Pressable><Pressable onPress={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setMessage(''); }}><Text style={styles.authSwitch}>{authMode === 'signin' ? 'New to UNHEARD? Create account' : 'Already registered? Sign in'}</Text></Pressable></View></KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.bg }, header: { height: 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { color: palette.text, fontSize: 24, fontWeight: '900', letterSpacing: 4 }, tagline: { color: '#887d8b', fontSize: 8, letterSpacing: 2, marginTop: 3 },
  accountButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  accountGlyph: { color: palette.text, fontSize: 18, fontWeight: '700' }, avatarSmall: { width: 38, height: 38, borderRadius: 19 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, padding: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: palette.line }, tab: { flex: 1, paddingVertical: 11, alignItems: 'center', borderRadius: 10 }, tabActive: { backgroundColor: 'rgba(223,76,145,0.16)', borderWidth: 1, borderColor: 'rgba(223,76,145,0.22)' }, tabText: { color: '#8f8796', fontSize: 11, fontWeight: '600' }, tabTextActive: { color: '#ffd7e9' },
  heading: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }, eyebrow: { color: palette.pink, fontSize: 9, fontWeight: '800', letterSpacing: 2.2 }, headingTitle: { color: palette.text, fontSize: 30, fontWeight: '800', letterSpacing: -1.2, marginTop: 4 }, releaseCount: { color: '#77717e', fontSize: 9, letterSpacing: 1.4, paddingBottom: 5 },
  search: { marginHorizontal: 20, marginBottom: 15, paddingHorizontal: 15, height: 45, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: 'rgba(255,255,255,0.035)', color: palette.text, fontSize: 12 }, grid: { paddingHorizontal: 16, paddingBottom: 120 }, gridRow: { gap: 12, marginBottom: 14 },
  trackCard: { flex: 1, minWidth: 0 }, coverWrap: { aspectRatio: 0.88, borderRadius: 16, overflow: 'hidden', backgroundColor: palette.panel2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)' }, cover: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }, coverMark: { color: 'rgba(255,255,255,0.22)', fontSize: 90, fontWeight: '900' }, coverShade: { ...StyleSheet.absoluteFill }, score: { position: 'absolute', top: 12, right: 12, alignItems: 'flex-end' }, scoreValue: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: -1 }, scoreLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 7, letterSpacing: 1.4 }, coverBottom: { position: 'absolute', left: 12, right: 12, bottom: 13 }, trackTitle: { color: '#fff', fontSize: 14, fontWeight: '800', letterSpacing: -0.3 }, artist: { color: 'rgba(255,255,255,0.76)', fontSize: 10, marginTop: 4 }, heart: { position: 'absolute', top: 10, left: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.36)', alignItems: 'center', justifyContent: 'center' }, heartText: { color: '#f5eff7', fontSize: 21, lineHeight: 25 }, heartActive: { color: '#ff6ba8' }, trackMeta: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 3, paddingTop: 8 }, genre: { color: '#968d9d', fontSize: 9, flex: 1 }, ratings: { color: '#716b78', fontSize: 9 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }, mutedText: { color: palette.muted, fontSize: 12, lineHeight: 19, textAlign: 'center' }, empty: { alignItems: 'center', paddingHorizontal: 35, paddingTop: 75 }, emptyTitle: { color: palette.text, fontSize: 18, fontWeight: '700', marginBottom: 8 }, retry: { marginTop: 18, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: 'rgba(223,76,145,0.16)' }, retryText: { color: '#ffc6df', fontWeight: '700', fontSize: 11 },
  miniPlayer: { position: 'absolute', bottom: 10, left: 12, right: 12, height: 66, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(25,22,30,0.97)', flexDirection: 'row', alignItems: 'center', padding: 8, gap: 10 }, miniCover: { width: 48, height: 48, borderRadius: 10 }, miniCoverFallback: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#48223b', alignItems: 'center', justifyContent: 'center' }, coverMarkSmall: { color: '#e9b5d0', fontSize: 25, fontWeight: '900' }, miniInfo: { flex: 1 }, miniTitle: { color: '#fff', fontSize: 12, fontWeight: '700' }, miniArtist: { color: '#9e96a4', fontSize: 10, marginTop: 4 }, miniPlay: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }, miniPlayText: { color: '#fff', fontSize: 19 }, miniHeart: { width: 32, alignItems: 'center' },
  playerScreen: { flex: 1, backgroundColor: palette.bg, paddingHorizontal: 28, paddingBottom: 38, alignItems: 'center', justifyContent: 'space-between' }, playerTop: { width: '100%', height: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, closePlayer: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }, closePlayerText: { color: '#fff', fontSize: 30, lineHeight: 34 }, playerOverline: { color: '#c4b8c6', fontSize: 9, fontWeight: '800', letterSpacing: 2.2 }, playerArtwork: { width: '100%', aspectRatio: 1, maxWidth: 360, borderRadius: 22, backgroundColor: '#241522' }, playerArtworkFallback: { alignItems: 'center', justifyContent: 'center' }, playerDetails: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 28 }, playerTitle: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: -0.7 }, playerArtist: { color: '#b0a5b4', fontSize: 13, marginTop: 7 }, playerHeart: { color: '#fff', fontSize: 34 }, progressBlock: { width: '100%', marginTop: 24 }, progressTrack: { height: 4, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 3, overflow: 'hidden' }, progressFill: { height: 4, backgroundColor: palette.pink, borderRadius: 3 }, timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }, timeText: { color: '#8c8291', fontSize: 10, fontVariant: ['tabular-nums'] }, controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 38, marginTop: 18 }, skipButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, skipText: { color: '#e9e2ec', fontSize: 23 }, bigPlay: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#f7edf3', alignItems: 'center', justifyContent: 'center' }, bigPlayText: { color: '#181018', fontSize: 25, fontWeight: '800' }, playerFoot: { color: '#736a79', fontSize: 9, letterSpacing: 1.2, marginTop: 18 },
  ratingPanel: { width: '100%', marginTop: 18, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }, ratingHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }, ratingTitle: { color: '#e9dbe7', fontSize: 9, fontWeight: '900', letterSpacing: 1.5 }, ratingUnlock: { color: '#b98ca7', fontSize: 9, fontVariant: ['tabular-nums'] }, ratingRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 }, ratingLabel: { flex: 1, color: '#a69ba9', fontSize: 10 }, ratingStep: { width: 25, height: 24, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }, ratingStepText: { color: '#fff', fontSize: 16 }, ratingValue: { width: 34, textAlign: 'center', color: '#fff', fontSize: 11, fontWeight: '800' }, rateButton: { height: 38, borderRadius: 10, backgroundColor: palette.pink2, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, ratingMessage: { color: '#d8a4c0', fontSize: 9, textAlign: 'center', marginTop: 7 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 22 }, authCard: { padding: 24, borderRadius: 24, backgroundColor: '#15121a', borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)' }, authClose: { alignSelf: 'flex-end', width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }, authCloseText: { color: '#b9b0be', fontSize: 28 }, authBrand: { color: palette.pink, fontSize: 11, fontWeight: '900', letterSpacing: 3, marginTop: 5 }, authTitle: { color: '#fff', fontSize: 27, fontWeight: '800', marginTop: 12 }, authSubtitle: { color: '#9d93a3', fontSize: 12, marginTop: 6, marginBottom: 24 }, authInput: { height: 50, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', color: '#fff', marginBottom: 12, backgroundColor: 'rgba(255,255,255,0.035)' }, authMessage: { color: '#ff9ebf', fontSize: 11, marginBottom: 12 }, primaryButton: { height: 49, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.pink2, marginTop: 8 }, primaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' }, secondaryButton: { height: 43, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.line, marginTop: 20 }, secondaryButtonText: { color: '#d8cedb', fontSize: 12 }, authSwitch: { color: '#d4a0bd', fontSize: 11, textAlign: 'center', marginTop: 19 },
  profileContent: { padding: 20, paddingBottom: 120 }, profileCard: { alignItems: 'center', paddingVertical: 30, paddingHorizontal: 20, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: palette.line }, profileAvatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#402038', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, profileAvatarImage: { width: 84, height: 84 }, profileAvatarLetter: { color: '#ffd9eb', fontSize: 32, fontWeight: '900' }, profileName: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 16 }, profileHandle: { color: '#918899', fontSize: 12, marginTop: 4 }, iqPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: 'rgba(223,76,145,0.13)', marginTop: 13 }, iqText: { color: '#ffc1dc', fontSize: 11, fontWeight: '800' }, sectionTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 28, marginBottom: 8 },
});
