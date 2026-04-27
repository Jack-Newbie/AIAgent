'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

// 赛道类型
export interface Track {
  id: string;
  title: string;
  description: string;
  contestId?: string;
  contest?: {
    id: string;
    title: string;
  };
  channelKey?: string | null;
  baseUrl?: string | null;
  model?: string | null;
  hasDedicatedToken?: boolean;
}

// 上下文类型
interface TrackContextType {
  // 当前选中的赛道 ID
  selectedTrackId: string | null;
  // 设置当前赛道
  setSelectedTrackId: (trackId: string | null) => void;
  // 当前赛道详情
  currentTrack: Track | null;
  // 设置当前赛道详情
  setCurrentTrack: (track: Track | null) => void;
  // 所有可用赛道
  availableTracks: Track[];
  // 设置可用赛道
  setAvailableTracks: (tracks: Track[]) => void;
  // 获取赛道配置（用于 API 调用）
  getTrackConfig: (trackId: string | null) => {
    trackId: string | null;
    channelKey: string | null;
    baseUrl: string | null;
    model: string | null;
    hasDedicatedToken: boolean;
  };
  // 根据ID查找赛道
  findTrackById: (trackId: string) => Track | null;
}

// 创建上下文
const TrackContext = createContext<TrackContextType | undefined>(undefined);

// Provider 组件
export function TrackProvider({ children }: { children: ReactNode }) {
  const [selectedTrackId, setSelectedTrackIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return 'meme';
    return localStorage.getItem('selectedTrackId') || 'meme';
  });
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [availableTracks, setAvailableTracks] = useState<Track[]>([]);

  const setSelectedTrackId = useCallback((trackId: string | null) => {
    setSelectedTrackIdState(trackId);
    if (typeof window !== 'undefined') {
      if (trackId) localStorage.setItem('selectedTrackId', trackId);
      else localStorage.removeItem('selectedTrackId');
    }
  }, []);

  // 根据ID查找赛道
  const findTrackById = useCallback((trackId: string): Track | null => {
    return availableTracks.find(t => t.id === trackId) || null;
  }, [availableTracks]);

  // 获取赛道配置
  const getTrackConfig = useCallback((trackId: string | null) => {
    if (!trackId) {
      return {
        trackId: null,
        channelKey: null,
        baseUrl: null,
        model: null,
        hasDedicatedToken: false,
      };
    }

    const track = availableTracks.find(t => t.id === trackId);
    if (track) {
      return {
        trackId: track.id,
        channelKey: track.channelKey || null,
        baseUrl: track.baseUrl || null,
        model: track.model || null,
        hasDedicatedToken: track.hasDedicatedToken || false,
      };
    }

    // 如果找不到赛道，返回默认值
    return {
      trackId,
      channelKey: null,
      baseUrl: null,
      model: null,
      hasDedicatedToken: false,
    };
  }, [availableTracks]);

  return (
    <TrackContext.Provider
      value={{
        selectedTrackId,
        setSelectedTrackId,
        currentTrack,
        setCurrentTrack,
        availableTracks,
        setAvailableTracks,
        getTrackConfig,
        findTrackById,
      }}
    >
      {children}
    </TrackContext.Provider>
  );
}

// 自定义 Hook
export function useTrack() {
  const context = useContext(TrackContext);
  if (context === undefined) {
    throw new Error('useTrack must be used within a TrackProvider');
  }
  return context;
}
