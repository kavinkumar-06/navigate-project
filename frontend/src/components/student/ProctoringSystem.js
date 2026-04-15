import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography, Paper, Alert, Snackbar } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

const ProctoringSystem = ({ onViolation, isTakingAssessment }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const previousFrameRef = useRef(null);
  const animationRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [showWarning, setShowWarning] = useState(false);

  // Initialize camera
  useEffect(() => {
    if (!isTakingAssessment) return;

    let stream = null;

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { width: 320, height: 240 },
          audio: false
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraActive(true);
          setPermissionDenied(false);
        }
      } catch (err) {
        console.error('Error accessing camera:', err);
        setPermissionDenied(true);
        triggerViolation('Camera access denied. Video proctoring is required for this assessment.');
      }
    };

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isTakingAssessment]);

  // Movement detection loop
  useEffect(() => {
    if (!cameraActive || !isTakingAssessment) return;

    let lastCheck = Date.now();
    const CHECK_INTERVAL = 1000; // Check every 1 second
    const DIFF_THRESHOLD = 40; // R,G,B difference to count as a change
    const PIXEL_CHANGE_RATIO = 0.15; // 15% of pixels changed constitutes "movement"

    const detectMovement = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const now = Date.now();
        if (now - lastCheck >= CHECK_INTERVAL) {
          lastCheck = now;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          
          // Draw current video frame to canvas
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const currentFrame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          
          if (previousFrameRef.current) {
            let changedPixels = 0;
            const prevData = previousFrameRef.current.data;
            const currData = currentFrame.data;
            const totalPixels = currentFrame.width * currentFrame.height;

            // Simple pixel diffing
            for (let i = 0; i < currData.length; i += 4) {
              const diffR = Math.abs(currData[i] - prevData[i]);
              const diffG = Math.abs(currData[i+1] - prevData[i+1]);
              const diffB = Math.abs(currData[i+2] - prevData[i+2]);
              
              if (diffR > DIFF_THRESHOLD || diffG > DIFF_THRESHOLD || diffB > DIFF_THRESHOLD) {
                changedPixels++;
              }
            }

            const changeRatio = changedPixels / totalPixels;
            
            if (changeRatio > PIXEL_CHANGE_RATIO) {
              triggerViolation('Excessive movement detected in camera feed.');
            }
          }
          
          previousFrameRef.current = currentFrame;
        }
      }
      
      animationRef.current = requestAnimationFrame(detectMovement);
    };

    animationRef.current = requestAnimationFrame(detectMovement);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [cameraActive, isTakingAssessment]);

  // Tab switching detection
  useEffect(() => {
    if (!isTakingAssessment) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerViolation('Tab switched or browser minimized. Please stay on the assessment page.');
      }
    };

    const handleBlur = () => {
      triggerViolation('Window lost focus. Please stay on the assessment page.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isTakingAssessment]);

  const triggerViolation = (message) => {
    setWarningMessage(message);
    setShowWarning(true);
    if (onViolation) {
      onViolation({ type: 'proctoring', message, timestamp: new Date() });
    }
  };

  const handleCloseWarning = () => {
    setShowWarning(false);
  };

  if (!isTakingAssessment) return null;

  return (
    <>
      <Paper 
        elevation={4} 
        sx={{ 
          position: 'fixed', 
          bottom: 20, 
          right: 20, 
          width: 240, 
          overflow: 'hidden',
          borderRadius: 2,
          zIndex: 9999,
          border: permissionDenied ? '2px solid red' : cameraActive ? '2px solid #4caf50' : '2px solid #ff9800'
        }}
      >
        <Box sx={{ bgcolor: 'text.primary', color: 'background.paper', p: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="caption" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {cameraActive ? <VideocamIcon fontSize="small" color="success" /> : <VideocamOffIcon fontSize="small" color="error" />}
            AI Proctoring Active
          </Typography>
        </Box>
        
        <Box sx={{ position: 'relative', width: '100%', pt: '75%', bgcolor: '#000' }}>
          {permissionDenied ? (
            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', p: 2, textAlign: 'center' }}>
              <VideocamOffIcon color="error" sx={{ mb: 1 }} />
              <Typography variant="caption" color="error">Camera Blocked</Typography>
            </Box>
          ) : (
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted 
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scaleX(-1)' // Mirror effect
              }}
            />
          )}
        </Box>
        
        {/* Hidden canvas for motion processing */}
        <canvas 
          ref={canvasRef} 
          width={160} 
          height={120} 
          style={{ display: 'none' }} 
        />
      </Paper>

      <Snackbar 
        open={showWarning} 
        autoHideDuration={6000} 
        onClose={handleCloseWarning}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert 
          onClose={handleCloseWarning} 
          severity="warning" 
          variant="filled"
          icon={<WarningAmberIcon fontSize="inherit" />}
          sx={{ width: '100%', boxShadow: 3 }}
        >
          {warningMessage}
        </Alert>
      </Snackbar>
    </>
  );
};

export default ProctoringSystem;
