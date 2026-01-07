import AnimatedButton from '@/components/AnimatedButton';
import AnimatedFlashcard from '@/components/AnimatedFlashcard';
import AnimatedProgressBar from '@/components/AnimatedProgressBar';
import { dbService, Flashcard, Lesson } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export default function StudyScreen() {
  const params = useLocalSearchParams();
  const lessonId = params.lessonId ? parseInt(params.lessonId as string) : null;

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [progress, setProgress] = useState({ studiedCards: 0, mastery: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Animation values
  const cardOpacity = useSharedValue(1);
  const cardTranslateX = useSharedValue(0);

  // Ensure currentIndex is always valid
  useEffect(() => {
    if (flashcards.length > 0 && currentIndex >= flashcards.length) {
      setCurrentIndex(0);
    }
  }, [flashcards.length, currentIndex]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Ensure database is initialized
      await dbService.init();

      if (!lessonId) {
        // If no lesson selected, show first lesson
        const lessons = await dbService.getAllLessons();
        console.log('Loaded lessons:', lessons.length);
        if (lessons.length > 0) {
          const firstLesson = lessons[0];
          await loadLessonData(firstLesson.id);
        } else {
          setError('No lessons available. Please check database initialization.');
        }
      } else {
        await loadLessonData(lessonId);
      }
    } catch (err) {
      console.error('Error loading data:', err);
      setError(`Failed to load data: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const loadLessonData = async (id: number) => {
    try {
      const lessonData = await dbService.getLessonById(id);
      console.log('Lesson data:', lessonData);
      
      const cards = await dbService.getFlashcardsByLessonId(id);
      console.log('Flashcards loaded:', cards.length);
      
      const progressData = await dbService.getUserProgress(id);
      const studiedCount = await dbService.getStudiedFlashcardsCount(id);
      console.log('Progress data:', progressData);
      console.log('Studied flashcards count:', studiedCount);

      if (lessonData) {
        setLesson(lessonData);
        setFlashcards(cards);
        // Start from the last studied flashcard if available
        if (cards.length > 0) {
          let startIndex = 0;
          if (studiedCount > 0) {
            // Get the last studied flashcard index
            const lastStudiedIndex = await dbService.getLastStudiedFlashcardIndex(id);
            console.log(`Lesson ${id}: Last studied flashcard index: ${lastStudiedIndex}, Total studied: ${studiedCount}`);
            
            // Continue from the next card after the last studied one
            if (lastStudiedIndex >= 0) {
              startIndex = lastStudiedIndex + 1;
              // Make sure we don't exceed the array bounds
              if (startIndex >= cards.length) {
                startIndex = cards.length - 1; // Start from last card if we've studied all
              }
            }
          }
          console.log(`Starting from flashcard index: ${startIndex} (card ${startIndex + 1} of ${cards.length})`);
          setCurrentIndex(startIndex);
          setIsFlipped(false);
        }
        const mastery = cards.length > 0 ? (studiedCount / cards.length) * 100 : 0;
        setProgress({
          studiedCards: studiedCount,
          mastery: mastery,
        });
      } else {
        setError('Lesson not found');
      }
    } catch (err) {
      console.error('Error loading lesson data:', err);
      setError(`Failed to load lesson: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleFlip = async () => {
    setIsFlipped(!isFlipped);
    // Mark flashcard as studied when user flips to see definition
    if (!isFlipped && lesson && currentCard) {
      await dbService.markFlashcardAsStudied(currentCard.id, lesson.id);
    }
  };

  const handleNext = async () => {
    // Mark current flashcard as studied before moving to next
    if (lesson && currentCard) {
      await dbService.markFlashcardAsStudied(currentCard.id, lesson.id);
    }

    if (currentIndex < flashcards.length - 1 && flashcards.length > 0) {
      // Animate card out
      cardOpacity.value = withTiming(0, { duration: 200 });
      cardTranslateX.value = withSpring(-300);
      
      setTimeout(async () => {
        const nextIndex = currentIndex + 1;
        if (nextIndex < flashcards.length && flashcards[nextIndex]) {
          setCurrentIndex(nextIndex);
          setIsFlipped(false);
          // Animate card in
          cardTranslateX.value = 300;
          cardOpacity.value = withTiming(1, { duration: 200 });
          cardTranslateX.value = withSpring(0);
          await updateProgress();
        }
      }, 200);
    } else {
      // Finished all cards, save study session
      if (lesson) {
        await dbService.saveStudySession(lesson.id, flashcards.length);
        await updateProgress();
      }
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0 && flashcards.length > 0) {
      // Animate card out
      cardOpacity.value = withTiming(0, { duration: 200 });
      cardTranslateX.value = withSpring(300);
      
      setTimeout(() => {
        const prevIndex = currentIndex - 1;
        if (prevIndex >= 0 && flashcards[prevIndex]) {
          setCurrentIndex(prevIndex);
          setIsFlipped(false);
          // Animate card in
          cardTranslateX.value = -300;
          cardOpacity.value = withTiming(1, { duration: 200 });
          cardTranslateX.value = withSpring(0);
        }
      }, 200);
    }
  };

  const handleRefresh = async () => {
    if (!lesson) return;
    
    // Show confirmation alert
    Alert.alert(
      'Reset Lesson',
      'Are you sure you want to reset this lesson? This will clear all your progress and studied flashcards for this lesson.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              // Reset lesson progress (delete all studied flashcards)
              await dbService.resetLessonProgress(lesson.id);
              
              // Animate card out
              cardOpacity.value = withTiming(0, { duration: 200 });
              
              setTimeout(async () => {
                // Reset to first flashcard
                setCurrentIndex(0);
                setIsFlipped(false);
                
                // Reload lesson data to update progress
                await loadLessonData(lesson.id);
                
                // Animate card in
                cardOpacity.value = withTiming(1, { duration: 200 });
              }, 200);
            } catch (error) {
              console.error('Error resetting lesson:', error);
              Alert.alert('Error', 'Failed to reset lesson. Please try again.');
            }
          },
        },
      ]
    );
  };

  const updateProgress = async () => {
    if (!lesson) return;
    // Get actual count of studied flashcards from database
    const studiedCount = await dbService.getStudiedFlashcardsCount(lesson.id);
    const newMastery = (studiedCount / flashcards.length) * 100;
    
    await dbService.updateProgress(lesson.id, studiedCount, newMastery);
    setProgress({ studiedCards: studiedCount, mastery: newMastery });
  };

  const handlePronounce = () => {
    const currentWord = flashcards[currentIndex]?.word;
    if (currentWord) {
      // Stop any ongoing speech
      Speech.stop();
      // Speak the word with English (US) language
      Speech.speak(currentWord, {
        language: 'en-US',
        pitch: 1.0,
        rate: 0.9,
      });
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={loadData}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!lesson || flashcards.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>No flashcards available</Text>
        <TouchableOpacity style={styles.retryButton} onPress={loadData}>
          <Text style={styles.retryButtonText}>Reload</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentCard = flashcards[currentIndex];
  
  // Safety check
  if (!currentCard) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading flashcard...</Text>
      </View>
    );
  }

  const progressPercentage = ((currentIndex + 1) / flashcards.length) * 100;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      {/* Lesson Info */}
      <View style={styles.lessonInfo}>
        <View style={styles.lessonHeader}>
          <Text style={styles.lessonIcon}>{lesson.icon}</Text>
          <View style={styles.lessonTextContainer}>
            <Text style={styles.lessonTitle}>{lesson.title}</Text>
            <Text style={styles.lessonSubtitle}>
              {lesson.difficulty} • {flashcards.length} cards
            </Text>
          </View>
          <Text style={styles.cardCounter}>
            {currentIndex + 1}/{flashcards.length}
          </Text>
        </View>
      </View>

      {/* Flashcard */}
      <Animated.View
        style={[
          styles.flashcardContainer,
          {
            opacity: cardOpacity,
            transform: [{ translateX: cardTranslateX }],
          },
        ]}
      >
        <AnimatedFlashcard
          word={currentCard.word}
          phonetic={currentCard.phonetic}
          definition={currentCard.definition}
          definitionVi={currentCard.definitionVi}
          example={currentCard.example}
          isFlipped={isFlipped}
          onFlip={handleFlip}
          onPronounce={handlePronounce}
        />
      </Animated.View>

      {/* Navigation Buttons */}
      <View style={styles.navigationButtons}>
        <AnimatedButton
          onPress={handlePrevious}
          title="Previous"
          icon="chevron-back"
          variant="outline"
          disabled={currentIndex === 0}
          style={styles.navButtonLeft}
        />

        <TouchableOpacity style={styles.refreshButton} onPress={handleRefresh}>
          <Ionicons name="refresh-circle" size={28} color="#0a7ea4" />
        </TouchableOpacity>

        <AnimatedButton
          onPress={handleNext}
          title="Next"
          icon="chevron-forward"
          variant="primary"
          disabled={currentIndex === flashcards.length - 1}
          style={styles.navButtonRight}
        />
      </View>

      {/* Progress Bar */}
      <View style={styles.progressSection}>
        <Text style={styles.progressTitle}>Study Progress</Text>
        <AnimatedProgressBar progress={progressPercentage} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  contentContainer: {
    paddingBottom: 100,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
    color: '#666',
  },
  header: {
    padding: 20,
    paddingTop: 60,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  lessonInfo: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  lessonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  lessonIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  lessonTextContainer: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  lessonSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  cardCounter: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
  },
  flashcardContainer: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  flashcard: {
    backgroundColor: '#0a7ea4',
    borderRadius: 20,
    padding: 30,
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  flashcardFront: {
    alignItems: 'center',
    width: '100%',
  },
  flashcardBack: {
    alignItems: 'center',
    width: '100%',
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
    marginBottom: 24,
    fontStyle: 'italic',
  },
  flashcardDefinition: {
    fontSize: 20,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 28,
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
  navigationButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 24,
    gap: 12,
  },
  navButtonLeft: {
    flex: 1,
    marginRight: 6,
  },
  navButtonRight: {
    flex: 1,
    marginLeft: 6,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
  },
  prevButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#0a7ea4',
  },
  prevButtonText: {
    color: '#0a7ea4',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 4,
  },
  refreshButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#0a7ea4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextButton: {
    backgroundColor: '#0a7ea4',
  },
  nextButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 4,
  },
  progressSection: {
    paddingHorizontal: 20,
  },
  progressTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginRight: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#0a7ea4',
    borderRadius: 4,
  },
  progressPercentage: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
    minWidth: 50,
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  retryButton: {
    backgroundColor: '#0a7ea4',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignSelf: 'center',
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

