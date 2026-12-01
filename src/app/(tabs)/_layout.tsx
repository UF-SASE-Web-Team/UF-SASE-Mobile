import React from 'react';
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SaseFlask } from '@/components/ui/SaseFlask';
import { useTheme } from '@/theme';

// React Navigation now types tab colours as any ColorValue, numbers included; the
// icon font's typings haven't caught up, though the colour it receives is a string.
type IconColor = React.ComponentProps<typeof Ionicons>['color'];

export default function TabsLayout() {
  const { colors, isDark } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isDark
          ? colors.surface.saseBlue.primary
          : colors.surface.saseBlue.secondary,
        tabBarInactiveTintColor: colors.content.onBase.secondary,
        tabBarStyle: {
          backgroundColor: colors.surface.base.primary,
          borderTopColor: colors.border.base.subtle,
          borderTopWidth: 1,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <SaseFlask width={size} height={size} fill={color} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="events"
        options={{
          title: 'Events',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color as IconColor} />
          ),
        }}
      />
      <Tabs.Screen
        name="programs"
        options={{
          title: 'Programs',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={size} color={color as IconColor} />
          ),
        }}
      />
      <Tabs.Screen
        name="resources"
        options={{
          title: 'Resources',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="folder-outline" size={size} color={color as IconColor} />
          ),
        }}
      />
    </Tabs>
  );
}
