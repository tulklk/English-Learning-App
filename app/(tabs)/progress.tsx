import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { dbService, Lesson, UserProgress, TestResult, StudySession } from '@/services/database';
import { Ionicons } from '@expo/vector-icons';

interface LessonWithProgress extends Lesson {
  progress?: UserProgress;
}

export default function ProgressScreen() {
  const [totalWords, setTotalWords] = useState(0);
  const [avgScore, setAvgScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [todayWords, setTodayWords] = useState(0);
  const [lessonsWithProgress, setLessonsWithProgress] = useState<LessonWithProgress[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);

  useEffect(() => {
    loadProgressData();
  }, []);

  const loadProgressData = async () => {
    const [total, avg, currentStreak, today, lessons, progress, testResults, studySessions] = await Promise.all([
      dbService.getTotalWordsStudied(),
      dbService.getAverageScore(),
      dbService.getCurrentStreak(),
      dbService.getTodayWordsStudied(),
      dbService.getAllLessons(),
      dbService.getAllUserProgress(),
      dbService.getTestResults(),
      dbService.getRecentStudySessions(5),
    ]);

    setTotalWords(total);
    setAvgScore(avg);
    setStreak(currentStreak);
    setTodayWords(today);

    // Combine lessons with progress
    const lessonsWithProgressData = lessons.map((lesson) => ({
      ...lesson,
      progress: progress.find((p) => p.lessonId === lesson.id),
    }));
    setLessonsWithProgress(lessonsWithProgressData);

    // Format recent activity
    const activity: any[] = [];
    
    // Add test results
    testResults.slice(0, 3).forEach((result) => {
      const lesson = lessons.find((l) => l.id === result.lessonId);
      if (lesson) {
        const date = new Date(result.completedAt);
        const now = new Date();
        const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
        
        let timeLabel = '';
        if (diffDays === 0) timeLabel = 'Today';
        else if (diffDays === 1) timeLabel = 'Yesterday';
        else timeLabel = `${diffDays} days ago`;

        activity.push({
          type: 'test',
          lesson: lesson.title,
          icon: lesson.icon,
          timeLabel,
          score: Math.round((result.score / result.totalQuestions) * 100),
        });
      }
    });

    // Add study sessions
    studySessions.slice(0, 2).forEach((session) => {
      const lesson = lessons.find((l) => l.id === session.lessonId);
      if (lesson) {
        const date = new Date(session.completedAt);
        const now = new Date();
        const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
        
        let timeLabel = '';
        if (diffDays === 0) timeLabel = 'Today';
        else if (diffDays === 1) timeLabel = 'Yesterday';
        else timeLabel = `${diffDays} days ago`;

        activity.push({
          type: 'study',
          lesson: lesson.title,
          icon: lesson.icon,
          timeLabel,
          cards: session.cardsStudied,
        });
      }
    });

    setRecentActivity(activity.sort((a, b) => {
      // Sort by recency (simplified)
      return 0;
    }).slice(0, 5));
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appTitle}>English Master</Text>
        <Text style={styles.subtitle}>Learn English with flashcards & tests</Text>
      </View>

      {/* Progress Overview */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your Progress</Text>
        <Text style={styles.sectionSubtitle}>Track your learning journey</Text>

        <View style={styles.statsGrid}>
          <View style={[styles.statCard, styles.statCardBlue]}>
            <Ionicons name="eye" size={32} color="#fff" />
            <Text style={styles.statLabel}>Total Words</Text>
            <Text style={styles.statValue}>{totalWords}</Text>
          </View>

          <View style={[styles.statCard, styles.statCardTeal]}>
            <Ionicons name="trending-up" size={32} color="#fff" />
            <Text style={styles.statLabel}>Avg Score</Text>
            <Text style={styles.statValue}>{avgScore}%</Text>
          </View>

          <View style={[styles.statCard, styles.statCardOrange]}>
            <Ionicons name="flame" size={32} color="#fff" />
            <Text style={styles.statLabel}>Streak</Text>
            <Text style={styles.statValue}>{streak} days</Text>
          </View>

          <View style={[styles.statCard, styles.statCardGreen]}>
            <Ionicons name="time" size={32} color="#fff" />
            <Text style={styles.statLabel}>Today</Text>
            <Text style={styles.statValue}>{todayWords}</Text>
            <Text style={styles.statSubtext}>words studied</Text>
          </View>
        </View>
      </View>

      {/* Lessons Mastery */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Lessons Mastery</Text>
        <View style={styles.masteryList}>
          {lessonsWithProgress.map((item) => {
            const mastery = item.progress?.mastery || 0;
            return (
              <View key={item.id} style={styles.masteryItem}>
                <Text style={styles.masteryIcon}>{item.icon}</Text>
                <View style={styles.masteryInfo}>
                  <Text style={styles.masteryTitle}>{item.title}</Text>
                  <View style={styles.masteryProgressBar}>
                    <View
                      style={[
                        styles.masteryProgressFill,
                        { width: `${mastery}%` },
                      ]}
                    />
                  </View>
                </View>
                <Text style={styles.masteryPercentage}>{Math.round(mastery)}%</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Recent Activity */}
      {recentActivity.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <View style={styles.activityList}>
            {recentActivity.map((activity, index) => (
              <View key={index} style={styles.activityItem}>
                <Text style={styles.activityIcon}>{activity.icon}</Text>
                <View style={styles.activityInfo}>
                  <Text style={styles.activityTitle}>{activity.lesson}</Text>
                  <Text style={styles.activitySubtitle}>
                    {activity.type === 'test'
                      ? `${activity.score}% score`
                      : `${activity.cards} cards`}
                  </Text>
                </View>
                <Text style={styles.activityTime}>{activity.timeLabel}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Motivational Card */}
      <View style={styles.motivationalCard}>
        <Ionicons name="trophy" size={48} color="#fff" />
        <Text style={styles.motivationalTitle}>Keep Going!</Text>
        <Text style={styles.motivationalText}>
          You're on a {streak}-day streak
        </Text>
        <Text style={styles.motivationalSubtext}>
          Study for {7 - streak} more days to earn the 'Week Warrior' badge! 🏆
        </Text>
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
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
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
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    width: '47%',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  statCardBlue: {
    backgroundColor: '#0a7ea4',
  },
  statCardTeal: {
    backgroundColor: '#16a085',
  },
  statCardOrange: {
    backgroundColor: '#e67e22',
  },
  statCardGreen: {
    backgroundColor: '#27ae60',
  },
  statLabel: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginTop: 8,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
  },
  statSubtext: {
    fontSize: 12,
    color: '#fff',
    opacity: 0.8,
    marginTop: 4,
  },
  masteryList: {
    gap: 16,
  },
  masteryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
  },
  masteryIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  masteryInfo: {
    flex: 1,
  },
  masteryTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  masteryProgressBar: {
    height: 6,
    backgroundColor: '#e0e0e0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  masteryProgressFill: {
    height: '100%',
    backgroundColor: '#0a7ea4',
    borderRadius: 3,
  },
  masteryPercentage: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0a7ea4',
    marginLeft: 12,
    minWidth: 50,
  },
  activityList: {
    gap: 12,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
  },
  activityIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  activityInfo: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  activitySubtitle: {
    fontSize: 14,
    color: '#666',
  },
  activityTime: {
    fontSize: 14,
    color: '#999',
  },
  motivationalCard: {
    backgroundColor: '#e67e22',
    borderRadius: 16,
    padding: 24,
    marginHorizontal: 20,
    marginBottom: 20,
    alignItems: 'center',
  },
  motivationalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 16,
    marginBottom: 8,
  },
  motivationalText: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 8,
  },
  motivationalSubtext: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    textAlign: 'center',
  },
});

