import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../core/store';
import { JournalEntry, JournalMood } from '../core/types';
import { formatDateTime, formatDurationCompact, pickLocalImageDataUri } from '../core/format';

export const JournalScreen: React.FC = () => {
  const { colors, t, journal, addJournalEntry, unsealJournalEntry, deleteJournalEntry } = useApp();

  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<JournalMood>('calm');
  const [tagsInput, setTagsInput] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [audioSec, setAudioSec] = useState<number>(0);
  const [sealBody, setSealBody] = useState(true);
  const [search, setSearch] = useState('');
  const [revealedMap, setRevealedMap] = useState<Record<string, string>>({});

  // Web MediaRecorder & Audio playback refs
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return journal;
    return journal.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        e.tags.some((tg) => tg.toLowerCase().includes(q))
    );
  }, [journal, search]);

  const startVoiceRecording = async () => {
    setVoiceStatus(null);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((tr) => tr.stop());
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setAudioUri(reader.result);
            }
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        setRecordingSec(0);
        timerRef.current = setInterval(() => {
          setRecordingSec((s) => s + 1);
        }, 1000);
      } catch (err) {
        setVoiceStatus(String(err instanceof Error ? err.message : err));
      }
      return;
    }
    setVoiceStatus('Voice recording uses expo-audio on iOS/Android or microphone on Web.');
  };

  const stopVoiceRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setAudioSec(recordingSec);
    setRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const togglePlayAudio = (id: string, uri: string) => {
    if (Platform.OS !== 'web' || typeof Audio === 'undefined') return;
    if (playingId === id && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
      setPlayingId(null);
      return;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    const audio = new Audio(uri);
    audioElRef.current = audio;
    setPlayingId(id);
    audio.onended = () => setPlayingId(null);
    void audio.play();
  };

  const handleSave = async () => {
    if (!title.trim() && !body.trim() && !photoUri && !audioUri) return;
    const tags = tagsInput
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await addJournalEntry({
      title,
      body,
      mood,
      tags,
      photoUri: photoUri ?? undefined,
      audioUri: audioUri ?? undefined,
      audioDurationSec: audioUri ? Math.max(1, audioSec) : undefined,
      sealBody,
    });
    setTitle('');
    setBody('');
    setTagsInput('');
    setPhotoUri(null);
    setAudioUri(null);
    setAudioSec(0);
    setShowComposer(false);
  };

  const handleToggleReveal = async (entry: JournalEntry) => {
    if (revealedMap[entry.id] !== undefined) {
      setRevealedMap((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
      return;
    }
    const plain = await unsealJournalEntry(entry);
    setRevealedMap((prev) => ({ ...prev, [entry.id]: plain }));
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>{t.journal.title}</Text>
          <Text style={[styles.screenSub, { color: colors.textMuted }]}>{t.journal.subtitle}</Text>
        </View>
        <Pressable
          onPress={() => setShowComposer((v) => !v)}
          style={[styles.newBtn, { backgroundColor: colors.primary }]}
        >
          <Ionicons name={showComposer ? 'close' : 'add'} size={18} color={colors.primaryText} />
          <Text style={[styles.newBtnText, { color: colors.primaryText }]}>{t.journal.newEntry}</Text>
        </Pressable>
      </View>

      {/* Composer */}
      {showComposer ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t.journal.titlePlaceholder}
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={t.journal.bodyPlaceholder}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              styles.input,
              {
                minHeight: 90,
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />

          {/* Mood selector */}
          <View style={styles.chipRow}>
            {(['calm', 'happy', 'focused', 'challenging', 'proud'] as JournalMood[]).map((m) => {
              const sel = mood === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMood(m)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: sel ? colors.primary : colors.surfaceAlt,
                      borderColor: sel ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? colors.primaryText : colors.text }}>
                    {t.journal.moods[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={tagsInput}
            onChangeText={setTagsInput}
            placeholder="#tag1, #tag2"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />

          {/* Media controls */}
          <View style={styles.mediaRow}>
            <Pressable
              onPress={() => (recording ? stopVoiceRecording() : void startVoiceRecording())}
              style={[
                styles.mediaBtn,
                {
                  backgroundColor: recording ? colors.dangerSoft : colors.surfaceAlt,
                  borderColor: recording ? colors.danger : colors.border,
                },
              ]}
            >
              <Ionicons
                name={recording ? 'stop-circle' : 'mic-outline'}
                size={17}
                color={recording ? colors.danger : colors.primary}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: recording ? colors.danger : colors.text }}>
                {recording
                  ? `${t.journal.stopVoice} (${formatDurationCompact(recordingSec)})`
                  : audioUri
                    ? `✓ ${formatDurationCompact(audioSec)}`
                    : t.journal.recordVoice}
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                const uri = await pickLocalImageDataUri();
                if (uri) setPhotoUri(uri);
              }}
              style={[styles.mediaBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            >
              <Ionicons name="image-outline" size={17} color={colors.primary} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
                {photoUri ? '✓ ' + t.journal.addPhoto : t.journal.addPhoto}
              </Text>
            </Pressable>
          </View>

          {voiceStatus ? (
            <Text style={{ fontSize: 11, color: colors.warning, marginBottom: 8 }}>{voiceStatus}</Text>
          ) : null}

          {photoUri ? <Image source={{ uri: photoUri }} style={styles.previewImg} /> : null}

          <View style={styles.switchRow}>
            <Text style={{ fontSize: 13, color: colors.text, flex: 1 }}>{t.journal.sealEntryToggle}</Text>
            <Switch value={sealBody} onValueChange={setSealBody} />
          </View>

          <Pressable
            onPress={() => void handleSave()}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>{t.journal.saveEntry}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Search */}
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t.journal.searchPlaceholder}
        placeholderTextColor={colors.textMuted}
        style={[
          styles.searchInput,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
      />

      {/* Entries list */}
      {filtered.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="book-outline" size={32} color={colors.textMuted} />
          <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'center' }}>{t.journal.empty}</Text>
        </View>
      ) : (
        filtered.map((entry) => {
          const revealed = revealedMap[entry.id];
          return (
            <View
              key={entry.id}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.entryHead}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.entryTitle, { color: colors.text }]}>
                    {entry.title || formatDateTime(entry.createdAt)}
                  </Text>
                  <Text style={[styles.entryMeta, { color: colors.textMuted }]}>
                    {formatDateTime(entry.createdAt)} · {t.journal.moods[entry.mood]}
                  </Text>
                </View>
                <Pressable onPress={() => deleteJournalEntry(entry.id)} style={{ padding: 4 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              {entry.isSealed ? (
                <View style={[styles.sealedBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <View style={styles.sealedHead}>
                    <Ionicons name="lock-closed" size={14} color={colors.primary} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary, flex: 1 }}>
                      {revealed !== undefined ? 'AES-256-GCM Decrypted' : t.journal.sealedLockedHint}
                    </Text>
                    <Pressable onPress={() => void handleToggleReveal(entry)}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                        {revealed !== undefined ? t.journal.hideSealed : t.journal.revealSealed}
                      </Text>
                    </Pressable>
                  </View>
                  {revealed !== undefined ? (
                    <Text style={[styles.entryBody, { color: colors.text, marginTop: 8 }]}>{revealed}</Text>
                  ) : null}
                </View>
              ) : entry.body ? (
                <Text style={[styles.entryBody, { color: colors.textSecondary }]}>{entry.body}</Text>
              ) : null}

              {entry.audioUri ? (
                <Pressable
                  onPress={() => togglePlayAudio(entry.id, entry.audioUri!)}
                  style={[styles.audioBar, { backgroundColor: colors.primarySoft }]}
                >
                  <Ionicons
                    name={playingId === entry.id ? 'stop' : 'play'}
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                    {playingId === entry.id ? t.journal.stopPlay : t.journal.playVoice} (
                    {formatDurationCompact(entry.audioDurationSec ?? 1)})
                  </Text>
                </Pressable>
              ) : null}

              {entry.photoUri ? <Image source={{ uri: entry.photoUri }} style={styles.entryImg} /> : null}

              {entry.tags.length > 0 ? (
                <View style={styles.chipRow}>
                  {entry.tags.map((tg, i) => (
                    <View key={`${tg}-${i}`} style={[styles.tagPill, { backgroundColor: colors.surfaceAlt }]}>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>#{tg}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 110, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  screenTitle: { fontSize: 22, fontWeight: '800' },
  screenSub: { fontSize: 12, marginTop: 2 },
  newBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  newBtnText: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  searchInput: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  mediaRow: { flexDirection: 'row', gap: 8 },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  primaryBtn: { paddingVertical: 12, borderRadius: 13, alignItems: 'center' },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  previewImg: { width: '100%', height: 150, borderRadius: 12 },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 28, alignItems: 'center', gap: 10 },
  entryHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  entryTitle: { fontSize: 15, fontWeight: '700' },
  entryMeta: { fontSize: 11, marginTop: 2 },
  entryBody: { fontSize: 14, lineHeight: 21 },
  sealedBox: { borderRadius: 12, borderWidth: 1, padding: 11 },
  sealedHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  audioBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11 },
  entryImg: { width: '100%', height: 180, borderRadius: 12 },
  tagPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
});
