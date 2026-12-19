
"use client";

import { useCallback, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { listPhotos } from '@/lib/db';
import { scanFaces } from '@/lib/faces/pipeline';
import { fingerprint, ingestFile } from '@/lib/ingest';
import { loadSettings } from '@/lib/settings';

export default function UploadDropzone({ 
    onUploadComplete, 
    mode = 'default', 
    className, 
    children,
    onProcessingChange,
    onProblems
}: { 
    onProblems?: (problems: string[]) => void,
    onUploadComplete?: () => void, 
    mode?: 'default' | 'button', 
    className?: string, 
    children?: React.ReactNode,
    onProcessingChange?: (isProcessing: boolean) => void 
}) {
    const [isProcessing, setIsProcessing] = useState(false);
    
    // Helper to notify parent of processing state
    const updateProcessingState = (state: boolean) => {
        setIsProcessing(state);
        onProcessingChange?.(state);
    };

    const [progress, setProgress] = useState(0);
    const [statusMessage, setStatusMessage] = useState('');

    const onDrop = useCallback(async (acceptedFiles: File[], rejected: FileRejection[] = []) => {
        const files = [...acceptedFiles, ...rejected.map((r) => r.file as File)];
        if (files.length === 0) return;
        updateProcessingState(true);
        setProgress(0);
        const settings = loadSettings();
        const problems: string[] = [];
        let added = 0;
        try {
            void navigator.storage?.persist?.().catch(() => false);
            const known = new Set((await listPhotos()).map(fingerprint));
            for (const [index, file] of files.entries()) {
                setStatusMessage(`Processing ${file.name}...`);
                try {
                    if (known.has(fingerprint(file))) problems.push(`${file.name}: already in your library`);
                    else {
                        await ingestFile(file, { placeNames: settings.placeNames });
                        known.add(fingerprint(file));
                        added++;
                    }
                } catch (error) {
                    const full = error instanceof DOMException && error.name === 'QuotaExceededError';
                    problems.push(`${file.name}: ${full ? 'not enough browser storage' : error instanceof Error ? error.message : 'failed'}`);
                }
                setProgress(Math.round(((index + 1) / files.length) * 100));
            }
        } catch (error) {
            console.error(error);
            problems.push("Your browser's storage could not be opened.");
        }
        updateProcessingState(false);
        setStatusMessage('');
        if (problems.length) onProblems?.(problems);
        if (added > 0) {
            onUploadComplete?.();
            if (settings.faces) void scanFaces();
        }
    }, [onUploadComplete, onProblems]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        useFsAccessApi: false,
        accept: {
            'image/*': ['.heic', '.heif', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']
        }
    });

    if (mode === 'button') {
        return (
            <div {...getRootProps()} className={`relative ${isProcessing ? 'pointer-events-none opacity-50' : ''}`}>
                <input {...getInputProps()} />
                <button
                    className={className || "bg-white text-black px-6 py-2 rounded-full text-xs font-bold shadow-xl hover:scale-105 active:scale-95 transition-all whitespace-nowrap"}
                >
                    {isProcessing ? `UPLOADING ${progress}%` : (children || 'ADD PHOTOS')}
                </button>
            </div>
        );
    }

    return (
        <div
            {...getRootProps()}
            className={`
        border-2 border-dashed rounded-2xl py-8 px-6 text-center cursor-pointer transition-colors flex flex-col items-center justify-center min-h-[140px]
        ${isDragActive ? 'border-accent-warm bg-accent-warm/10' : 'border-neutral-700 hover:border-neutral-500 hover:bg-white/[0.02]'}
        ${isProcessing ? 'pointer-events-none opacity-50' : ''}
      `}
        >
            <input {...getInputProps()} />
            {
                isProcessing ? (
                    <div className="flex flex-col items-center">
                        <div className="loading-dots text-accent-warm mb-2">
                            <span></span><span></span><span></span>
                        </div>
                        <p className="text-neutral-400">Processing {progress}%...</p>
                        {statusMessage && (
                            <p className="text-neutral-500 text-xs mt-1">{statusMessage}</p>
                        )}
                    </div>
                ) : isDragActive ? (
                    <p className="text-accent-warm font-medium">Drop photos here...</p>
                ) : (
                    <div className="space-y-2">
                        <p className="text-lg font-medium text-white">Drag & drop photos</p>
                        <p className="text-sm text-neutral-500">or click to select files</p>
                    </div>
                )
            }
        </div>
    );
}
