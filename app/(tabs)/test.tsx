import { dbService, Lesson, TestQuestion } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
  interpolate,
  withDelay,
} from 'react-native-reanimated';

// Animated Lesson Card Component
const AnimatedLessonCard = ({ item, index, difficultyColors, onPress }: {
  item: Lesson & { cardCount: number; testResult?: { score: number; totalQuestions: number } | null };
  index: number;
  difficultyColors: { bg: string; text: string };
  onPress: () => void;
}) => {
  const cardOpacity = useSharedValue(0);
  const cardTranslateY = useSharedValue(50);
  
  React.useEffect(() => {
    cardOpacity.value = withDelay(
      index * 100,
      withTiming(1, { duration: 300 })
    );
    cardTranslateY.value = withDelay(
      index * 100,
      withSpring(0, { damping: 15, stiffness: 100 })
    );
  }, [index]);
  
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateY: cardTranslateY.value }],
  }));
  
  return (
    <Animated.View style={cardAnimatedStyle}>
      <TouchableOpacity
        style={styles.lessonCard}
        onPress={onPress}
      >
        <View style={styles.lessonCardHeader}>
          <View style={[styles.lessonIconContainer, { backgroundColor: item.iconColor + '20' }]}>
            <Text style={styles.lessonIcon}>{item.icon}</Text>
          </View>
          <View style={styles.lessonInfo}>
            <Text style={styles.lessonTitle}>{item.title}</Text>
            <Text style={styles.lessonCategory}>{item.category}</Text>
            <Text style={styles.cardCount}>{item.cardCount} flashcards</Text>
            {item.testResult && (
              <View style={styles.testResultBadge}>
                {item.testResult.score === item.testResult.totalQuestions ? (
                  <View style={styles.testResultPerfect}>
                    <Ionicons name="checkmark-circle" size={14} color="#4CAF50" />
                    <Text style={styles.testResultTextPerfect}>
                      Perfect: {item.testResult.score}/{item.testResult.totalQuestions}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.testResultWithErrors}>
                    <Ionicons name="alert-circle" size={14} color="#F44336" />
                    <Text style={styles.testResultTextWithErrors}>
                      {item.testResult.totalQuestions - item.testResult.score} wrong: {item.testResult.score}/{item.testResult.totalQuestions}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
          <View style={[styles.difficultyBadge, { backgroundColor: difficultyColors.bg }]}>
            <Text style={[styles.difficultyText, { color: difficultyColors.text }]}>
              {item.difficulty}
            </Text>
          </View>
        </View>
        <View style={styles.lessonCardFooter}>
          <Ionicons name="arrow-forward" size={20} color="#0a7ea4" />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

export default function TestScreen() {
  const params = useLocalSearchParams();
  const lessonId = params.lessonId ? parseInt(params.lessonId as string) : null;

  const [lessonsWithCount, setLessonsWithCount] = useState<(Lesson & { cardCount: number; testResult?: { score: number; totalQuestions: number } | null })[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(lessonId);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [questions, setQuestions] = useState<(Omit<TestQuestion, 'id' | 'lessonId' | 'options'> & { options: string[] })[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [showResult, setShowResult] = useState(false);
  const [showLessonSelection, setShowLessonSelection] = useState(!lessonId);
  const [showAnswerFeedback, setShowAnswerFeedback] = useState(false);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('TOEIC');
  const [testResult, setTestResult] = useState<{ correct: number; incorrect: number; total: number } | null>(null);

  // Animation values - MUST be declared before any conditional returns
  const questionCardOpacity = useSharedValue(1);
  const questionCardTranslateX = useSharedValue(0);
  const feedbackScale = useSharedValue(0);
  const feedbackOpacity = useSharedValue(0);
  const optionButtonScale = useSharedValue(1);
  const progressWidth = useSharedValue(0);
  const resultScale = useSharedValue(0);
  const resultOpacity = useSharedValue(0);

  // Animated styles - MUST be declared before any conditional returns
  const questionCardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: questionCardOpacity.value,
    transform: [{ translateX: questionCardTranslateX.value }],
  }));

  const feedbackAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: feedbackScale.value }],
    opacity: feedbackOpacity.value,
  }));

  const progressBarAnimatedStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%`,
  }));

  const resultAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: resultScale.value }],
    opacity: resultOpacity.value,
  }));

  useEffect(() => {
    loadLessons();
    if (lessonId) {
      setSelectedLessonId(lessonId);
      setShowLessonSelection(false);
      loadTestData(lessonId);
    }
  }, [lessonId]);

  // Update progress bar when currentIndex changes
  useEffect(() => {
    if (questions.length > 0) {
      const newProgress = ((currentIndex + 1) / questions.length) * 100;
      progressWidth.value = withSpring(newProgress, { damping: 15, stiffness: 100 });
    }
  }, [currentIndex, questions.length]);

  // Reload test data when screen is focused (e.g., after studying flashcards)
  useFocusEffect(
    useCallback(() => {
      if (selectedLessonId) {
        loadTestData(selectedLessonId);
      }
    }, [selectedLessonId])
  );

  const loadLessons = async () => {
    const allLessons = await dbService.getAllLessons();
    
    // Load card count and test results for each lesson
    const lessonsWithCardCount = await Promise.all(
      allLessons.map(async (lesson) => {
        const flashcards = await dbService.getFlashcardsByLessonId(lesson.id);
        // Get latest test result for this lesson
        const testResults = await dbService.getTestResults(lesson.id);
        const latestTestResult = testResults.length > 0 ? testResults[0] : null;
        
        return {
          ...lesson,
          cardCount: flashcards.length,
          testResult: latestTestResult ? { score: latestTestResult.score, totalQuestions: latestTestResult.totalQuestions } : null,
        };
      })
    );
    setLessonsWithCount(lessonsWithCardCount);
  };

  const handleLessonSelect = async (id: number) => {
    setSelectedLessonId(id);
    setShowLessonSelection(false);
    await loadTestData(id);
  };

  const loadTestData = async (id: number) => {
    try {
      // Ensure database is initialized
      await dbService.init();
      
      const lessonData = await dbService.getLessonById(id);
      // Only get test questions for studied flashcards
      const testQuestions = await dbService.getTestQuestionsForStudiedFlashcards(id);
      
      console.log(`Loaded ${testQuestions.length} test questions for lesson ${id}`);

      if (lessonData) {
        setLesson(lessonData);
        setQuestions(testQuestions);
        // Reset test state
        setCurrentIndex(0);
        setSelectedAnswer(null);
        setAnswers({});
        setShowResult(false);
        setShowAnswerFeedback(false);
        // Reset animations
        questionCardOpacity.value = 1;
        questionCardTranslateX.value = 0;
        feedbackScale.value = 0;
        feedbackOpacity.value = 0;
        progressWidth.value = 0;
      }
    } catch (error) {
      console.error('Error loading test data:', error);
    }
  };

  const handleAnswerSelect = (answer: string) => {
    if (showAnswerFeedback) return; // Don't allow changing answer after feedback is shown
    
    setSelectedAnswer(answer);
    setAnswers({ ...answers, [currentIndex]: answer });
    
    // Show feedback immediately with animation
    const currentQuestion = questions[currentIndex];
    const isCorrect = answer === currentQuestion.correctAnswer;
    setIsAnswerCorrect(isCorrect);
    setShowAnswerFeedback(true);
    
    // Animate feedback appearance
    feedbackScale.value = withSpring(1, { damping: 12, stiffness: 100 });
    feedbackOpacity.value = withTiming(1, { duration: 300 });
    
    // Animate option button
    optionButtonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withSpring(1, { damping: 8, stiffness: 200 })
    );
  };

  const handleSubmit = () => {
    if (!selectedAnswer || !showAnswerFeedback) return;

    const newAnswers = { ...answers, [currentIndex]: selectedAnswer };
    setAnswers(newAnswers);

    // Reset feedback state
    setShowAnswerFeedback(false);
    setIsAnswerCorrect(false);
    
    // Reset feedback animation
    feedbackScale.value = 0;
    feedbackOpacity.value = 0;

    if (currentIndex < questions.length - 1) {
      // Animate question card out
      questionCardOpacity.value = withTiming(0, { duration: 200 });
      questionCardTranslateX.value = withSpring(-300, { damping: 15 });
      
      setTimeout(() => {
        setCurrentIndex(currentIndex + 1);
        setSelectedAnswer(newAnswers[currentIndex + 1] || null);
        
        // Animate question card in
        questionCardTranslateX.value = 300;
        questionCardOpacity.value = withTiming(1, { duration: 200 });
        questionCardTranslateX.value = withSpring(0, { damping: 15 });
        
        // Update progress bar
        const newProgress = ((currentIndex + 2) / questions.length) * 100;
        progressWidth.value = withSpring(newProgress, { damping: 15, stiffness: 100 });
      }, 200);
    } else {
      // Test completed
      calculateScore(newAnswers);
    }
  };

  const calculateScore = async (finalAnswers: Record<number, string>) => {
    // Animate result screen
    resultScale.value = withSpring(1, { damping: 12, stiffness: 100 });
    resultOpacity.value = withTiming(1, { duration: 400 });
    
    let correct = 0;
    let incorrect = 0;
    
    questions.forEach((q, index) => {
      if (finalAnswers[index] === q.correctAnswer) {
        correct++;
      } else {
        incorrect++;
      }
    });

    if (lesson) {
      await dbService.saveTestResult(lesson.id, correct, questions.length);
    }

    setTestResult({
      correct,
      incorrect,
      total: questions.length,
    });
    setShowResult(true);
  };

  const handleTryAgain = () => {
    setShowResult(false);
    setTestResult(null);
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setAnswers({});
    setShowAnswerFeedback(false);
    setIsAnswerCorrect(false);
    // Reset animations
    questionCardOpacity.value = 1;
    questionCardTranslateX.value = 0;
    feedbackScale.value = 0;
    feedbackOpacity.value = 0;
    progressWidth.value = 0;
    resultScale.value = 0;
    resultOpacity.value = 0;
  };

  const handleBackToLessons = async () => {
    setShowResult(false);
    setTestResult(null);
    setShowLessonSelection(true);
    setSelectedLessonId(null);
    setLesson(null);
    setCurrentIndex(0);
    setSelectedAnswer(null);
    setAnswers({});
    setShowAnswerFeedback(false);
    setIsAnswerCorrect(false);
    // Reload lessons to update test results
    await loadLessons();
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Beginner':
        return { bg: '#E8F5E9', text: '#2E7D32' };
      case 'Intermediate':
        return { bg: '#FFF3E0', text: '#E65100' };
      case 'Advanced':
        return { bg: '#FFEBEE', text: '#C62828' };
      default:
        return { bg: '#E8F5E9', text: '#2E7D32' };
    }
  };

  // Show lesson selection if no lesson is selected or user wants to change
  if (showLessonSelection || !selectedLessonId) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Select a Lesson to Test</Text>
          <Text style={styles.sectionSubtitle}>Choose a lesson to start your test</Text>
        </View>

        {/* Category Selector Tabs */}
        <View style={styles.categoryTabs}>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'TOEIC' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('TOEIC')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'TOEIC' && styles.categoryTabTextActive,
              ]}
            >
              TOEIC
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.categoryTab,
              selectedCategory === 'IELTS' && styles.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory('IELTS')}
          >
            <Text
              style={[
                styles.categoryTabText,
                selectedCategory === 'IELTS' && styles.categoryTabTextActive,
              ]}
            >
              IELTS
            </Text>
          </TouchableOpacity>
        </View>

        {lessonsWithCount.filter(lesson => lesson.category === selectedCategory).length === 0 ? (
          <View style={styles.emptyCategoryState}>
            <Ionicons name="book-outline" size={48} color="#ccc" />
            <Text style={styles.emptyCategoryText}>No lessons available for {selectedCategory}</Text>
          </View>
        ) : (
          <FlatList
            data={lessonsWithCount.filter(lesson => lesson.category === selectedCategory)}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.lessonsList}
            renderItem={({ item, index }) => {
              const difficultyColors = getDifficultyColor(item.difficulty);
              return (
                <AnimatedLessonCard
                  item={item}
                  index={index}
                  difficultyColors={difficultyColors}
                  onPress={() => handleLessonSelect(item.id)}
                />
              );
            }}
          />
        )}
      </View>
    );
  }

  if (!lesson) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (questions.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="book-outline" size={64} color="#ccc" />
          <Text style={styles.emptyStateTitle}>No flashcards studied yet</Text>
          <Text style={styles.emptyStateText}>
            Study some flashcards first before taking the test!
          </Text>
          <TouchableOpacity
            style={styles.backToLessonsButton}
            onPress={() => {
              setShowLessonSelection(true);
              setSelectedLessonId(null);
              setLesson(null);
            }}
          >
            <Ionicons name="arrow-back" size={20} color="#fff" />
            <Text style={styles.backToLessonsButtonText}>Back to Lessons</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Show test result screen
  if (showResult && testResult) {
    const isPerfect = testResult.incorrect === 0;
    const scorePercentage = Math.round((testResult.correct / testResult.total) * 100);

    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.appTitle}>English Master</Text>
          <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
        </View>

        <Animated.View style={[styles.resultContainer, resultAnimatedStyle]}>
          {isPerfect ? (
            <>
              <View style={styles.resultIconContainer}>
                <Ionicons name="trophy" size={80} color="#FFD700" />
              </View>
              <Text style={styles.resultTitle}>Congratulations!</Text>
              <Text style={styles.resultSubtitle}>You completed the test perfectly!</Text>
              <View style={styles.scoreContainer}>
                <Text style={styles.scoreText}>{testResult.correct}/{testResult.total}</Text>
                <Text style={styles.scorePercentage}>{scorePercentage}%</Text>
              </View>
              <View style={styles.successMessage}>
                <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                <Text style={styles.successMessageText}>
                  You&apos;ve completed this test! Continue studying to unlock more vocabulary.
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.resultIconContainer}>
                <Ionicons name="alert-circle" size={80} color="#FF9800" />
              </View>
              <Text style={styles.resultTitle}>Test Completed</Text>
              <Text style={styles.resultSubtitle}>You have {testResult.incorrect} incorrect answer{testResult.incorrect > 1 ? 's' : ''}</Text>
              <View style={styles.scoreContainer}>
                <Text style={styles.scoreText}>{testResult.correct}/{testResult.total}</Text>
                <Text style={styles.scorePercentage}>{scorePercentage}%</Text>
              </View>
              <View style={styles.errorMessage}>
                <Ionicons name="close-circle" size={24} color="#F44336" />
                <Text style={styles.errorMessageText}>
                  You have {testResult.incorrect} incorrect answer{testResult.incorrect > 1 ? 's' : ''}. Try again to improve your score!
                </Text>
              </View>
            </>
          )}

          <View style={styles.resultButtons}>
            {!isPerfect && (
              <TouchableOpacity
                style={styles.tryAgainButton}
                onPress={handleTryAgain}
              >
                <Ionicons name="refresh" size={20} color="#fff" />
                <Text style={styles.tryAgainButtonText}>Try Again</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.backToLessonsResultButton}
              onPress={handleBackToLessons}
            >
              <Ionicons name="arrow-back" size={20} color="#0a7ea4" />
              <Text style={styles.backToLessonsResultButtonText}>Back to Lessons</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    );
  }

  const currentQuestion = questions[currentIndex];
  const options = Array.isArray(currentQuestion.options)
    ? currentQuestion.options
    : [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      {/* Test Info */}
      <View style={styles.testInfo}>
        <View style={styles.testHeader}>
          <Text style={styles.testIcon}>{lesson.icon}</Text>
          <Text style={styles.testTitle}>{lesson.title} Test</Text>
          <TouchableOpacity
            style={styles.changeLessonButton}
            onPress={() => {
              setShowLessonSelection(true);
              setSelectedLessonId(null);
            }}
          >
            <Ionicons name="swap-horizontal" size={20} color="#0a7ea4" />
          </TouchableOpacity>
        </View>
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <Animated.View style={[styles.progressFill, progressBarAnimatedStyle]} />
          </View>
          <Text style={styles.progressText}>{currentIndex + 1}/{questions.length}</Text>
        </View>
      </View>

      {/* Question Card */}
      <Animated.View style={[styles.questionCard, questionCardAnimatedStyle]}>
        <Text style={styles.questionLabel}>What is the definition of:</Text>
        <Text style={styles.questionWord}>{currentQuestion.word}</Text>

        <View style={styles.optionsContainer}>
          {options.map((option, index) => {
            const isSelected = selectedAnswer === option;
            const isCorrect = option === currentQuestion.correctAnswer;
            const showFeedback = showAnswerFeedback && isSelected;
            
            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.optionButton,
                  isSelected && styles.optionButtonSelected,
                  showFeedback && isCorrect && styles.optionButtonCorrect,
                  showFeedback && !isCorrect && isSelected && styles.optionButtonIncorrect,
                ]}
                onPress={() => handleAnswerSelect(option)}
                disabled={showAnswerFeedback}
              >
                <View style={styles.optionContent}>
                  <Text
                    style={[
                      styles.optionText,
                      isSelected && styles.optionTextSelected,
                      showFeedback && isCorrect && styles.optionTextCorrect,
                      showFeedback && !isCorrect && isSelected && styles.optionTextIncorrect,
                    ]}
                  >
                    {option}
                  </Text>
                  {showFeedback && (
                    <Ionicons
                      name={isCorrect ? "checkmark-circle" : "close-circle"}
                      size={24}
                      color={isCorrect ? "#4CAF50" : "#F44336"}
                    />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {showAnswerFeedback && (
          <Animated.View style={[
            styles.feedbackContainer,
            isAnswerCorrect ? styles.feedbackCorrect : styles.feedbackIncorrect,
            feedbackAnimatedStyle
          ]}>
            <Ionicons
              name={isAnswerCorrect ? "checkmark-circle" : "close-circle"}
              size={24}
              color={isAnswerCorrect ? "#4CAF50" : "#F44336"}
            />
            <Text style={[
              styles.feedbackText,
              isAnswerCorrect ? styles.feedbackTextCorrect : styles.feedbackTextIncorrect
            ]}>
              {isAnswerCorrect ? "Correct!" : "Incorrect. The correct answer is: " + currentQuestion.correctAnswer}
            </Text>
          </Animated.View>
        )}

        <TouchableOpacity
          style={[
            styles.submitButton,
            (!selectedAnswer || !showAnswerFeedback) && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!selectedAnswer || !showAnswerFeedback}
        >
          <Text style={styles.submitButtonText}>
            {currentIndex < questions.length - 1 ? 'Next Question' : 'Finish Test'}
          </Text>
        </TouchableOpacity>
      </Animated.View>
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
  testInfo: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  testHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  testIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  testTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  progressContainer: {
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
  progressText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
    minWidth: 50,
  },
  questionCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  questionLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  questionWord: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 32,
  },
  optionsContainer: {
    marginBottom: 24,
  },
  optionButton: {
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optionButtonSelected: {
    backgroundColor: '#E3F2FD',
    borderColor: '#0a7ea4',
  },
  optionText: {
    fontSize: 16,
    color: '#333',
  },
  optionTextSelected: {
    color: '#0a7ea4',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#0a7ea4',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  categoryTabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 4,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTabActive: {
    backgroundColor: '#0a7ea4',
  },
  categoryTabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  categoryTabTextActive: {
    color: '#fff',
  },
  lessonsList: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  lessonCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  lessonCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  lessonIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonIcon: {
    fontSize: 24,
  },
  lessonInfo: {
    flex: 1,
  },
  lessonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  lessonCategory: {
    fontSize: 14,
    color: '#666',
  },
  cardCount: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  testResultBadge: {
    marginTop: 8,
  },
  testResultPerfect: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    gap: 4,
  },
  testResultTextPerfect: {
    fontSize: 11,
    color: '#2E7D32',
    fontWeight: '600',
  },
  testResultWithErrors: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    gap: 4,
  },
  testResultTextWithErrors: {
    fontSize: 11,
    color: '#C62828',
    fontWeight: '600',
  },
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  lessonCardFooter: {
    alignItems: 'flex-end',
  },
  changeLessonButton: {
    padding: 8,
    marginLeft: 12,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  optionButtonCorrect: {
    backgroundColor: '#E8F5E9',
    borderColor: '#4CAF50',
  },
  optionButtonIncorrect: {
    backgroundColor: '#FFEBEE',
    borderColor: '#F44336',
  },
  optionTextCorrect: {
    color: '#4CAF50',
    fontWeight: '600',
  },
  optionTextIncorrect: {
    color: '#F44336',
    fontWeight: '600',
  },
  feedbackContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    gap: 12,
  },
  feedbackCorrect: {
    backgroundColor: '#E8F5E9',
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  feedbackIncorrect: {
    backgroundColor: '#FFEBEE',
    borderWidth: 1,
    borderColor: '#F44336',
  },
  feedbackText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  feedbackTextCorrect: {
    color: '#2E7D32',
  },
  feedbackTextIncorrect: {
    color: '#C62828',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    marginTop: 100,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 24,
    marginBottom: 12,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  emptyCategoryState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCategoryText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 16,
  },
  backToLessonsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    gap: 8,
    marginTop: 16,
  },
  backToLessonsButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultIconContainer: {
    marginBottom: 24,
  },
  resultTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  resultSubtitle: {
    fontSize: 18,
    color: '#666',
    marginBottom: 32,
    textAlign: 'center',
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  scoreText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#0a7ea4',
    marginBottom: 8,
  },
  scorePercentage: {
    fontSize: 24,
    color: '#666',
    fontWeight: '600',
  },
  successMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    width: '100%',
    gap: 12,
  },
  successMessageText: {
    flex: 1,
    fontSize: 16,
    color: '#2E7D32',
    lineHeight: 24,
  },
  errorMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 16,
    borderRadius: 12,
    marginBottom: 32,
    width: '100%',
    gap: 12,
  },
  errorMessageText: {
    flex: 1,
    fontSize: 16,
    color: '#C62828',
    lineHeight: 24,
  },
  resultButtons: {
    width: '100%',
    gap: 12,
  },
  tryAgainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  tryAgainButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  backToLessonsResultButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#0a7ea4',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  backToLessonsResultButtonText: {
    color: '#0a7ea4',
    fontSize: 16,
    fontWeight: '600',
  },
});

