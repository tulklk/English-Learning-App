import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  Extrapolate,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

interface AnimatedFlashcardProps {
  word: string;
  phonetic: string;
  definition: string;
  definitionVi?: string;
  example?: string;
  isFlipped: boolean;
  onFlip: () => void;
  onPronounce: () => void;
}

export default function AnimatedFlashcard({
  word,
  phonetic,
  definition,
  definitionVi,
  example,
  isFlipped,
  onFlip,
  onPronounce,
}: AnimatedFlashcardProps) {
  const flipRotation = useSharedValue(0);

  React.useEffect(() => {
    flipRotation.value = withSpring(isFlipped ? 180 : 0, {
      damping: 15,
      stiffness: 100,
    });
  }, [isFlipped]);

  const frontAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(
      flipRotation.value,
      [0, 180],
      [0, 180],
      Extrapolate.CLAMP
    );
    const opacity = interpolate(
      flipRotation.value,
      [0, 90, 180],
      [1, 0, 0],
      Extrapolate.CLAMP
    );
    const scale = interpolate(
      flipRotation.value,
      [0, 90, 180],
      [1, 0.8, 0.8],
      Extrapolate.CLAMP
    );

    return {
      transform: [{ rotateY: `${rotateY}deg` }, { scale }],
      opacity,
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(
      flipRotation.value,
      [0, 180],
      [180, 360],
      Extrapolate.CLAMP
    );
    const opacity = interpolate(
      flipRotation.value,
      [0, 90, 180],
      [0, 0, 1],
      Extrapolate.CLAMP
    );
    const scale = interpolate(
      flipRotation.value,
      [0, 90, 180],
      [0.8, 0.8, 1],
      Extrapolate.CLAMP
    );

    return {
      transform: [{ rotateY: `${rotateY}deg` }, { scale }],
      opacity,
    };
  });

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onFlip}
      style={styles.container}
    >
      <View style={styles.cardContainer}>
        {/* Front Side */}
        <Animated.View style={[styles.card, styles.frontCard, frontAnimatedStyle]}>
          <Text style={styles.flashcardLabel}>Word</Text>
          <Text style={styles.flashcardWord}>{word}</Text>
          <Text style={styles.flashcardPhonetic}>{phonetic}</Text>
          {definitionVi && (
            <Text style={styles.definitionViText}>{definitionVi}</Text>
          )}
          <TouchableOpacity
            style={styles.pronounceButton}
            onPress={(e) => {
              e.stopPropagation();
              onPronounce();
            }}
          >
            <Ionicons name="volume-high" size={20} color="#fff" />
            <Text style={styles.pronounceText}>Pronounce</Text>
          </TouchableOpacity>
          <Text style={styles.flipHint}>Tap to flip</Text>
        </Animated.View>

        {/* Back Side */}
        <Animated.View style={[styles.card, styles.backCard, backAnimatedStyle]}>
          <Text style={styles.flashcardLabel}>Definition</Text>
          <Text style={styles.flashcardDefinition}>{definition}</Text>
          {example && (
            <View style={styles.exampleContainer}>
              <Text style={styles.exampleLabel}>Example:</Text>
              <Text style={styles.exampleText}>{example}</Text>
            </View>
          )}
          <Text style={styles.flipHint}>Tap to flip</Text>
        </Animated.View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 24,
  },
  cardContainer: {
    width: '100%',
    height: 300,
  },
  card: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: '#0a7ea4',
    borderRadius: 20,
    padding: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  frontCard: {
    zIndex: 2,
  },
  backCard: {
    zIndex: 1,
  },
  flashcardLabel: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.8,
    marginBottom: 12,
  },
  flashcardWord: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 12,
    textAlign: 'center',
  },
  flashcardPhonetic: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  flashcardDefinition: {
    fontSize: 20,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 28,
    marginBottom: 16,
  },
  definitionViText: {
    fontSize: 18,
    color: '#fff',
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 20,
  },
  pronounceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    marginBottom: 20,
  },
  pronounceText: {
    color: '#fff',
    fontSize: 16,
    marginLeft: 8,
    fontWeight: '600',
  },
  exampleContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    padding: 16,
    borderRadius: 12,
    width: '100%',
    marginBottom: 20,
  },
  exampleLabel: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginBottom: 8,
  },
  exampleText: {
    fontSize: 16,
    color: '#fff',
    fontStyle: 'italic',
  },
  flipHint: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.7,
    marginTop: 20,
  },
});

