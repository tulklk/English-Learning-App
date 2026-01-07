import { dbService, GrammarRule } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

interface GrammarRuleWithProgress extends GrammarRule {
  studied: boolean;
}

export default function GrammarScreen() {
  const router = useRouter();
  const [grammarRules, setGrammarRules] = useState<GrammarRuleWithProgress[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Beginner');
  const [expandedRules, setExpandedRules] = useState<Set<number>>(new Set());

  const loadGrammarRules = useCallback(async () => {
    try {
      await dbService.init();
      const allRules = await dbService.getAllGrammarRules();
      const studiedRules = await dbService.getStudiedGrammarRules();
      const studiedIds = new Set(studiedRules.map(r => r.ruleId));

      const rulesWithProgress = allRules.map(rule => ({
        ...rule,
        studied: studiedIds.has(rule.id),
      }));

      setGrammarRules(rulesWithProgress);
    } catch (error) {
      console.error('Error loading grammar rules:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadGrammarRules();
    }, [loadGrammarRules])
  );

  const toggleRule = (ruleId: number) => {
    const newExpanded = new Set(expandedRules);
    if (newExpanded.has(ruleId)) {
      newExpanded.delete(ruleId);
    } else {
      newExpanded.add(ruleId);
    }
    setExpandedRules(newExpanded);
  };

  const handleStudyRule = async (ruleId: number) => {
    await dbService.markGrammarRuleAsStudied(ruleId);
    loadGrammarRules();
  };

  const handleTestGrammar = () => {
    router.push('/(tabs)/test?type=grammar');
  };

  const filteredRules = grammarRules.filter(rule => rule.difficulty === selectedDifficulty);
  const difficultyOrder = ['Beginner', 'Intermediate', 'Advanced'];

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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English Grammar</Text>
      </View>

      {/* Difficulty Selector */}
      <View style={styles.difficultyTabs}>
        {difficultyOrder.map((difficulty) => {
          const isActive = selectedDifficulty === difficulty;
          const colors = getDifficultyColor(difficulty);
          return (
            <TouchableOpacity
              key={difficulty}
              style={[
                styles.difficultyTab,
                isActive && { backgroundColor: colors.bg, borderColor: colors.text },
              ]}
              onPress={() => setSelectedDifficulty(difficulty)}
            >
              <Text
                style={[
                  styles.difficultyTabText,
                  isActive && { color: colors.text, fontWeight: '600' },
                ]}
              >
                {difficulty}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Grammar Rules List */}
      <View style={styles.rulesContainer}>
        {filteredRules.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={64} color="#ccc" />
            <Text style={styles.emptyStateText}>No grammar rules available</Text>
          </View>
        ) : (
          filteredRules.map((rule, index) => {
            const isExpanded = expandedRules.has(rule.id);
            const colors = getDifficultyColor(rule.difficulty);
            
            return (
              <AnimatedGrammarCard
                key={rule.id}
                rule={rule}
                index={index}
                isExpanded={isExpanded}
                colors={colors}
                onToggle={() => toggleRule(rule.id)}
                onStudy={() => handleStudyRule(rule.id)}
              />
            );
          })
        )}
      </View>

      {/* Test Button */}
      <TouchableOpacity style={styles.testButton} onPress={handleTestGrammar}>
        <Ionicons name="school" size={24} color="#fff" />
        <Text style={styles.testButtonText}>Test Grammar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const AnimatedGrammarCard = ({
  rule,
  index,
  isExpanded,
  colors,
  onToggle,
  onStudy,
}: {
  rule: GrammarRuleWithProgress;
  index: number;
  isExpanded: boolean;
  colors: { bg: string; text: string };
  onToggle: () => void;
  onStudy: () => void;
}) => {
  const cardOpacity = useSharedValue(0);
  const cardTranslateY = useSharedValue(50);
  const contentHeight = useSharedValue(0);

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

  React.useEffect(() => {
    contentHeight.value = withTiming(isExpanded ? 1 : 0, { duration: 300 });
  }, [isExpanded]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateY: cardTranslateY.value }],
  }));

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    maxHeight: contentHeight.value === 1 ? 1000 : 0,
    opacity: contentHeight.value,
  }));

  return (
    <Animated.View style={[styles.grammarCard, cardAnimatedStyle]}>
      <TouchableOpacity
        style={styles.grammarCardHeader}
        onPress={onToggle}
        activeOpacity={0.7}
      >
        <View style={styles.grammarCardHeaderLeft}>
          <View style={[styles.difficultyBadge, { backgroundColor: colors.bg }]}>
            <Text style={[styles.difficultyText, { color: colors.text }]}>
              {rule.difficulty}
            </Text>
          </View>
          <View style={styles.grammarCardInfo}>
            <Text style={styles.grammarCardTitle}>{rule.title}</Text>
            {rule.studied && (
              <View style={styles.studiedBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#4CAF50" />
                <Text style={styles.studiedText}>Studied</Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={24}
          color="#666"
        />
      </TouchableOpacity>

      <Animated.View style={[styles.grammarCardContent, contentAnimatedStyle]}>
        <View style={styles.grammarCardBody}>
          <Text style={styles.grammarCardDescription}>{rule.description}</Text>
          
          {rule.examples && rule.examples.length > 0 && (
            <View style={styles.examplesContainer}>
              <Text style={styles.examplesTitle}>Examples:</Text>
              {rule.examples.map((example, idx) => (
                <View key={idx} style={styles.exampleItem}>
                  <Text style={styles.exampleText}>{example}</Text>
                </View>
              ))}
            </View>
          )}

          {rule.usage && (
            <View style={styles.usageContainer}>
              <Text style={styles.usageTitle}>Usage:</Text>
              <Text style={styles.usageText}>{rule.usage}</Text>
            </View>
          )}

          {!rule.studied && (
            <TouchableOpacity
              style={styles.studyButton}
              onPress={onStudy}
            >
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.studyButtonText}>Mark as Studied</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  contentContainer: {
    paddingBottom: 100,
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
  difficultyTabs: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 20,
    gap: 12,
  },
  difficultyTab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  difficultyTabText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  rulesContainer: {
    paddingHorizontal: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    marginTop: 16,
  },
  grammarCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  grammarCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  grammarCardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  difficultyText: {
    fontSize: 11,
    fontWeight: '600',
  },
  grammarCardInfo: {
    flex: 1,
  },
  grammarCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  studiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  studiedText: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
  },
  grammarCardContent: {
    overflow: 'hidden',
  },
  grammarCardBody: {
    padding: 16,
    paddingTop: 0,
  },
  grammarCardDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    marginBottom: 16,
  },
  examplesContainer: {
    marginBottom: 16,
  },
  examplesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  exampleItem: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  exampleText: {
    fontSize: 14,
    color: '#333',
    fontStyle: 'italic',
  },
  usageContainer: {
    marginBottom: 16,
  },
  usageTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  usageText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
  },
  studyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    marginTop: 8,
  },
  studyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7ea4',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    marginHorizontal: 20,
    marginTop: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});

