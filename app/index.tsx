import { View, Text, Pressable, SafeAreaView, ScrollView } from "react-native";
import { Audio } from "expo-av";
import { useEffect, useRef, useState } from "react";
import { styles } from "@/style/indexStyles";

export default function HomeScreen() {
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordings, setRecordings] = useState<
    Array<{
      sound: Audio.Sound;
      duration: string;
      file: string | null;
      durationMs: number;
    }>
  >([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const timerRef = useRef<any>(null);
  const playbackTimerRef = useRef<any>(null);

  function formatTime(milliseconds: number) {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return seconds < 10 ? `${minutes}:0${seconds}` : `${minutes}:${seconds}`;
  }

  const getDurationFormatted = (milliseconds: number) => {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return seconds < 10 ? `${minutes}:0${seconds}` : `${minutes}:${seconds}`;
  };

  async function startRecording() {
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (perm.status === "granted") {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
        });
        const { recording: newRecording } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
        setRecording(newRecording);

        // start timer
        const startedAt = Date.now();
        setElapsedMs(0);
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setElapsedMs(Date.now() - startedAt);
        }, 250);
      }
    } catch (err) {}
  }

  async function stopRecording() {
    const currentRecording = recording;
    if (!currentRecording) return;

    // stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(null);

    await currentRecording.stopAndUnloadAsync();
    const { sound, status } =
      await currentRecording.createNewLoadedSoundAsync();
    const duration =
      "durationMillis" in status &&
      typeof (status as any).durationMillis === "number"
        ? getDurationFormatted((status as any).durationMillis)
        : getDurationFormatted(0);

    setRecordings([
      ...recordings,
      {
        sound,
        duration,
        file: currentRecording.getURI(),
        durationMs:
          "durationMillis" in status &&
          typeof (status as any).durationMillis === "number"
            ? (status as any).durationMillis
            : 0,
      },
    ]);
    setElapsedMs(0);
  }

  const clearRecording = () => {
    setRecordings([]);
    setPlayingIndex(null);
    setPlaybackPosition(0);
    setPlaybackDuration(0);
  };

  const playSound = async (sound: Audio.Sound, index: number) => {
    if (playingIndex !== null) {
      // Stop the currently playing sound
      const currentSound = recordings[playingIndex].sound;
      await currentSound.stopAsync();
      setPlayingIndex(null);
      setPlaybackPosition(0);
      setPlaybackDuration(0);
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    }

    if (playingIndex === index) {
      // If clicking the same recording, stop it
      await sound.stopAsync();
      setPlayingIndex(null);
      setPlaybackPosition(0);
      setPlaybackDuration(0);
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      return;
    }

    // Start playing the new sound
    setPlayingIndex(index);
    setPlaybackPosition(0);

    try {
      const status = await sound.getStatusAsync();
      if (
        "durationMillis" in status &&
        typeof status.durationMillis === "number"
      ) {
        setPlaybackDuration(status.durationMillis);
      }

      await sound.playAsync();

      // Start playback timer
      if (playbackTimerRef.current) clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = setInterval(async () => {
        const currentStatus = await sound.getStatusAsync();
        if (
          "positionMillis" in currentStatus &&
          typeof currentStatus.positionMillis === "number"
        ) {
          setPlaybackPosition(currentStatus.positionMillis);
        }
      }, 100);

      // Set up playback finished listener
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          setPlayingIndex(null);
          setPlaybackPosition(0);
          setPlaybackDuration(0);
          if (playbackTimerRef.current) {
            clearInterval(playbackTimerRef.current);
            playbackTimerRef.current = null;
          }
        }
      });
    } catch (error) {
      console.error("Error playing sound:", error);
    }
  };

  const seekToPosition = async (position: number) => {
    if (playingIndex !== null) {
      const sound = recordings[playingIndex].sound;
      await sound.setPositionAsync(position);
      setPlaybackPosition(position);
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
      }
    };
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Audio Recorder</Text>

        <View style={styles.timer}>
          {recording ? (
            <Text style={styles.timer}>{formatTime(elapsedMs)}</Text>
          ) : (
            <Text style={styles.timer}>00:00</Text>
          )}
        </View>

        <Pressable
          style={[styles.recordButton, recording && styles.recordButtonActive]}
          onPress={recording ? stopRecording : startRecording}
        >
          {recording ? (
            <View style={styles.stopIcon} />
          ) : (
            <View style={styles.recDot} />
          )}
        </Pressable>

        {recordings.length > 0 && (
          <View style={styles.list}>
            <View style={styles.listHeader}>
              <Text style={styles.sectionTitle}>Recordings</Text>
              <Pressable onPress={clearRecording}>
                <Text style={styles.clearText}>Clear All</Text>
              </Pressable>
            </View>

            {recordings.map((recording, index) => (
              <Pressable
                key={index}
                style={styles.card}
                onPress={() => playSound(recording.sound, index)}
              >
                <View style={styles.cardLeft}>
                  {playingIndex === index ? (
                    <View style={styles.pauseIcon}>
                      <View style={styles.pauseBar} />
                      <View style={styles.pauseBar} />
                    </View>
                  ) : (
                    <View style={styles.playTriangle} />
                  )}
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>Recording {index + 1}</Text>
                    <Text style={styles.cardMeta}>{recording.duration}</Text>
                  </View>
                  {playingIndex === index && (
                    <View style={styles.progressContainer}>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${(playbackPosition / playbackDuration) * 100}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
