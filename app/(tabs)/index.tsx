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
    if (playbackTimerRef.current) {
      clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
  };

  const startPlaybackTimer = async (sound: Audio.Sound) => {
    if (playbackTimerRef.current) {
      clearInterval(playbackTimerRef.current);
    }

    playbackTimerRef.current = setInterval(async () => {
      try {
        const status = await sound.getStatusAsync();
        if (status.isLoaded) {
          setPlaybackPosition(status.positionMillis || 0);
          setPlaybackDuration(status.durationMillis || 0);

          if (
            !status.isPlaying &&
            status.positionMillis === status.durationMillis
          ) {
            // Audio finished playing
            setPlayingIndex(null);
            setPlaybackPosition(0);
            clearInterval(playbackTimerRef.current);
            playbackTimerRef.current = null;
          }
        }
      } catch (error) {
        console.log("Error getting playback status:", error);
      }
    }, 100);
  };

  const playAudio = async (index: number) => {
    const recording = recordings[index];
    if (!recording) return;

    try {
      // Stop any currently playing audio
      if (playingIndex !== null && playingIndex !== index) {
        await recordings[playingIndex].sound.stopAsync();
      }

      // Clear existing timer
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }

      const status = await recording.sound.getStatusAsync();
      if (status.isLoaded && status.isPlaying) {
        // Already playing, pause it
        await recording.sound.pauseAsync();
        setPlayingIndex(null);
      } else {
        // Start or resume playing
        await recording.sound.replayAsync();
        setPlayingIndex(index);
        setPlaybackPosition(0);
        setPlaybackDuration(recording.durationMs);
        startPlaybackTimer(recording.sound);
      }
    } catch (error) {
      console.log("Error playing audio:", error);
    }
  };

  const pauseAudio = async (index: number) => {
    const recording = recordings[index];
    if (!recording) return;

    try {
      await recording.sound.pauseAsync();
      setPlayingIndex(null);
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    } catch (error) {
      console.log("Error pausing audio:", error);
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    };
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Recorder</Text>

        <Text style={styles.timer}>
          {recording
            ? formatTime(elapsedMs)
            : recordings.length
              ? "Ready"
              : "Tap to record"}
        </Text>

        <Pressable
          onPress={recording ? stopRecording : startRecording}
          style={({ pressed }) => [
            styles.recordButton,
            recording && styles.recordButtonActive,
            pressed && styles.recordButtonPressed,
          ]}
          android_ripple={{ color: "rgba(0,0,0,0.08)", borderless: false }}
          hitSlop={12}
        >
          {recording ? (
            <View style={styles.stopIcon} />
          ) : (
            <View style={styles.recDot} />
          )}
        </Pressable>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Recordings</Text>
          {recordings.length > 0 && (
            <Pressable onPress={clearRecording} hitSlop={8}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
        >
          {recordings.length === 0 ? (
            <Text style={styles.emptyText}>No recordings yet</Text>
          ) : (
            recordings.map((rec, index) => {
              const isPlaying = playingIndex === index;
              const progress =
                isPlaying && playbackDuration > 0
                  ? (playbackPosition / playbackDuration) * 100
                  : 0;
              const currentTime = isPlaying
                ? formatTime(playbackPosition)
                : "0:00";

              return (
                <View key={index} style={styles.card}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.cardLeft,
                      pressed && styles.cardPressed,
                    ]}
                    onPress={() => playAudio(index)}
                    hitSlop={6}
                  >
                    {isPlaying ? (
                      <View style={styles.pauseIcon}>
                        <View style={styles.pauseBar} />
                        <View style={styles.pauseBar} />
                      </View>
                    ) : (
                      <View style={styles.playTriangle} />
                    )}
                  </Pressable>

                  <View style={styles.cardBody}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardTitle}>
                        Recording {index + 1}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {isPlaying
                          ? currentTime + " / " + rec.duration
                          : rec.duration}
                      </Text>
                    </View>

                    {isPlaying && (
                      <View style={styles.progressContainer}>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              { width: `${Math.min(progress, 100)}%` },
                            ]}
                          />
                        </View>
                      </View>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
