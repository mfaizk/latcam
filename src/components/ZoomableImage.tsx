import React, { useEffect, useState } from 'react';
import { Image as RNImage } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDecay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const SPRING = { damping: 20, stiffness: 220, overshootClamping: true } as const;

interface Props {
  uri: string;
  width: number;
  height: number;
  /** false when swiped away — the zoom resets */
  active: boolean;
  onTap: () => void;
  onZoomChange: (zoomed: boolean) => void;
}

/** Pinch to zoom, drag to pan while zoomed, double-tap to zoom in / out. */
export function ZoomableImage({ uri, width, height, active, onTap, onZoomChange }: Props) {
  // Size of the image as drawn with "contain", needed to keep panning inside its edges
  const [fitted, setFitted] = useState({ w: width, h: height });
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    RNImage.getSize(uri, (w, h) => {
      const k = Math.min(width / w, height / h);
      setFitted({ w: w * k, h: h * k });
    }, () => undefined);
  }, [uri, width, height]);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const fw = useSharedValue(fitted.w);
  const fh = useSharedValue(fitted.h);

  useEffect(() => {
    fw.value = fitted.w;
    fh.value = fitted.h;
  }, [fitted, fw, fh]);

  const setZoomState = (z: boolean) => {
    setZoomed(z);
    onZoomChange(z);
  };

  // Reset when the page is swiped away
  useEffect(() => {
    if (!active) {
      scale.value = 1;
      savedScale.value = 1;
      tx.value = ty.value = savedTx.value = savedTy.value = 0;
      setZoomed(false);
    }
  }, [active, scale, savedScale, tx, ty, savedTx, savedTy]);

  const bounds = (s: number) => {
    'worklet';
    return {
      x: Math.max(0, (fw.value * s - width) / 2),
      y: Math.max(0, (fh.value * s - height) / 2),
    };
  };
  const clamp = (v: number, m: number) => {
    'worklet';
    return Math.min(m, Math.max(-m, v));
  };

  const settle = () => {
    'worklet';
    if (scale.value <= 1.02) {
      scale.value = withSpring(1, SPRING);
      tx.value = withSpring(0, SPRING);
      ty.value = withSpring(0, SPRING);
      savedScale.value = 1;
      savedTx.value = savedTy.value = 0;
      scheduleOnRN(setZoomState, false);
      return;
    }
    const b = bounds(scale.value);
    tx.value = withSpring(clamp(tx.value, b.x), SPRING);
    ty.value = withSpring(clamp(ty.value, b.y), SPRING);
    savedScale.value = scale.value;
    savedTx.value = clamp(tx.value, b.x);
    savedTy.value = clamp(ty.value, b.y);
  };

  const pinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
      savedTx.value = tx.value;
      savedTy.value = ty.value;
      scheduleOnRN(setZoomState, true);
    })
    .onUpdate((e) => {
      const next = Math.min(MAX_SCALE, Math.max(0.8, savedScale.value * e.scale));
      // Keep the point between the fingers under the fingers
      const fx = e.focalX - width / 2;
      const fy = e.focalY - height / 2;
      const k = next / savedScale.value;
      scale.value = next;
      tx.value = fx - (fx - savedTx.value) * k;
      ty.value = fy - (fy - savedTy.value) * k;
    })
    .onEnd(settle);

  const pan = Gesture.Pan()
    .enabled(zoomed)
    .averageTouches(true)
    .onStart(() => {
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    })
    .onUpdate((e) => {
      const b = bounds(scale.value);
      // A little resistance past the edges
      const rx = savedTx.value + e.translationX;
      const ry = savedTy.value + e.translationY;
      tx.value = Math.abs(rx) > b.x ? Math.sign(rx) * (b.x + (Math.abs(rx) - b.x) * 0.3) : rx;
      ty.value = Math.abs(ry) > b.y ? Math.sign(ry) * (b.y + (Math.abs(ry) - b.y) * 0.3) : ry;
    })
    .onEnd((e) => {
      const b = bounds(scale.value);
      tx.value = Math.abs(tx.value) > b.x ? withSpring(clamp(tx.value, b.x), SPRING) : withDecay({ velocity: e.velocityX, clamp: [-b.x, b.x] });
      ty.value = Math.abs(ty.value) > b.y ? withSpring(clamp(ty.value, b.y), SPRING) : withDecay({ velocity: e.velocityY, clamp: [-b.y, b.y] });
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(250)
    .onEnd((e) => {
      if (scale.value > 1.02) {
        scale.value = withTiming(1, { duration: 220 });
        tx.value = withTiming(0, { duration: 220 });
        ty.value = withTiming(0, { duration: 220 });
        savedScale.value = 1;
        savedTx.value = savedTy.value = 0;
        scheduleOnRN(setZoomState, false);
      } else {
        const s = DOUBLE_TAP_SCALE;
        const b = bounds(s);
        const nx = clamp(-(e.x - width / 2) * (s - 1), b.x);
        const ny = clamp(-(e.y - height / 2) * (s - 1), b.y);
        scale.value = withTiming(s, { duration: 220 });
        tx.value = withTiming(nx, { duration: 220 });
        ty.value = withTiming(ny, { duration: 220 });
        savedScale.value = s;
        savedTx.value = nx;
        savedTy.value = ny;
        scheduleOnRN(setZoomState, true);
      }
    });

  const singleTap = Gesture.Tap().onEnd(() => {
    scheduleOnRN(onTap);
  });

  const gesture = Gesture.Simultaneous(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, singleTap));

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={{ width, height, justifyContent: 'center', alignItems: 'center' }}>
        <Animated.Image source={{ uri }} style={[{ width, height }, style]} resizeMode="contain" />
      </Animated.View>
    </GestureDetector>
  );
}
