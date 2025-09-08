import { styles } from "@/style/indexStyles";
import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, Text, View } from "react-native";

export default function HomeScreen() {
  const [recordings, setRecordings] = useState<
    Array<{
      sound: any;
      duration: string;
      file: string | null;
      durationMs: number;
      uri: string;
    }>
  >([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [pausedIndex, setPausedIndex] = useState<number | null>(null);
  const timerRef = useRef<any>(null);
  const playbackTimerRef = useRef<any>(null);

  // Create recorder with default options
  const recorder = useAudioRecorder({
    extension: ".m4a",
    sampleRate: 44100,
    numberOfChannels: 2,
    bitRate: 128000,
    android: {
      extension: ".m4a",
      outputFormat: "mpeg4",
      audioEncoder: "aac",
    },
    ios: {
      extension: ".m4a",
      outputFormat: "mpeg4aac",
      audioQuality: 0x60, // HIGH quality
      sampleRate: 44100,
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false,
    },
    web: {
      mimeType: "audio/webm;codecs=opus",
      bitsPerSecond: 128000,
    },
  });

  // Get recorder state
  const recorderState = useAudioRecorderState(recorder);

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
      // Request permissions first
      const perm = await requestRecordingPermissionsAsync();
      if (perm.status === "granted") {
        // Set audio mode for recording
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });

        await recorder.prepareToRecordAsync();
        recorder.record();

        // start timer
        const startedAt = Date.now();
        setElapsedMs(0);
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setElapsedMs(Date.now() - startedAt);
        }, 250);
      }
    } catch (err) {
      console.error("Error starting recording:", err);
    }
  }

  async function stopRecording() {
    try {
      // stop timer
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      await recorder.stop();
      const status = recorder.getStatus();

      if (status.url) {
        // Create a new audio player for the recorded file using createAudioPlayer
        const player = createAudioPlayer(status.url, 100);

        // Use the elapsed time from recording as the duration since it's more reliable
        const actualDurationMs = elapsedMs || status.durationMillis || 0;
        const duration = getDurationFormatted(actualDurationMs);

        const newRecording = {
          sound: player,
          duration,
          file: status.url,
          durationMs: actualDurationMs,
          uri: status.url,
        };

        setRecordings([...recordings, newRecording]);

        // If duration is still 0, try to get it from the player after a short delay
        if (actualDurationMs === 0) {
          setTimeout(() => {
            const playerStatus = player.currentStatus;
            if (playerStatus.duration && playerStatus.duration > 0) {
              const correctDurationMs = playerStatus.duration * 1000;
              const correctDuration = getDurationFormatted(correctDurationMs);

              setRecordings((prevRecordings) =>
                prevRecordings.map((rec) =>
                  rec.uri === status.url
                    ? {
                        ...rec,
                        duration: correctDuration,
                        durationMs: correctDurationMs,
                      }
                    : rec
                )
              );
            }
          }, 100);
        }
      }

      setElapsedMs(0);
    } catch (err) {
      console.error("Error stopping recording:", err);
    }
  }

  const clearRecording = () => {
    setRecordings([]);
    setPlayingIndex(null);
    setPausedIndex(null);
    setPlaybackPosition(0);
    setPlaybackDuration(0);
  };

  const playSound = async (sound: any, index: number) => {
    // If there's a different recording playing, stop it first
    if (playingIndex !== null && playingIndex !== index) {
      const currentSound = recordings[playingIndex].sound;
      currentSound.pause();
      setPlayingIndex(null);
      setPausedIndex(null);
      setPlaybackPosition(0);
      setPlaybackDuration(0);
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    }

    // If this recording is currently playing, pause it
    if (playingIndex === index) {
      sound.pause();
      setPlayingIndex(null);
      setPausedIndex(index);
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      return;
    }

    // If this recording is paused, resume it
    if (pausedIndex === index) {
      setPlayingIndex(index);
      setPausedIndex(null);
      sound.play();

      // Resume playback timer
      if (playbackTimerRef.current) clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = setInterval(async () => {
        const currentStatus = sound.currentStatus;
        if (currentStatus.currentTime) {
          setPlaybackPosition(currentStatus.currentTime * 1000); // Convert to milliseconds
        }
      }, 100);
      return;
    }

    // Start playing the new sound from beginning
    setPlayingIndex(index);
    setPausedIndex(null);
    setPlaybackPosition(0);

    try {
      const status = sound.currentStatus;
      if (status.duration) {
        setPlaybackDuration(status.duration * 1000); // Convert to milliseconds
      }

      sound.play();

      // Start playback timer
      if (playbackTimerRef.current) clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = setInterval(async () => {
        const currentStatus = sound.currentStatus;
        if (currentStatus.currentTime) {
          setPlaybackPosition(currentStatus.currentTime * 1000); // Convert to milliseconds
        }
      }, 100);

      // Set up playback finished listener
      sound.addListener("playbackStatusUpdate", (status: any) => {
        if (status.didJustFinish) {
          setPlayingIndex(null);
          setPausedIndex(null);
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
      await sound.seekTo(position / 1000); // Convert from milliseconds to seconds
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
          {recorderState.isRecording ? (
            <Text style={styles.timer}>{formatTime(elapsedMs)}</Text>
          ) : (
            <Text style={styles.timer}>00:00</Text>
          )}
        </View>

        <Pressable
          style={[
            styles.recordButton,
            recorderState.isRecording && styles.recordButtonActive,
          ]}
          onPress={recorderState.isRecording ? stopRecording : startRecording}
        >
          {recorderState.isRecording ? (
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
              <View key={index} style={styles.card}>
                <Pressable onPress={() => playSound(recording.sound, index)}>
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
                </Pressable>
                <View style={styles.cardBody}>
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>Recording {index + 1}</Text>
                    <Text style={styles.cardMeta}>{recording.duration}</Text>
                  </View>
                  {(playingIndex === index || pausedIndex === index) && (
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
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
