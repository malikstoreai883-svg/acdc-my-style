/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, ChangeEvent, useRef } from 'react';
import { motion } from 'framer-motion';
import { generateRockImage } from './services/geminiService';
import PolaroidCard from './components/PolaroidCard';
import { createAlbumPage } from './lib/albumUtils';
import Footer from './components/Footer';

const STYLE_VARIATIONS = [
    'Backstage Grit', 
    'Stage Thunder', 
    'Highway to Art', 
    'High Voltage',
    'Sunset Rider',
    'Jailbreak',
    "Rock 'n' Roll Train",
    'Cannon Salute'
];

const GHOST_POLAROIDS_CONFIG = [
  { initial: { x: "-150%", y: "-100%", rotate: -30 }, transition: { delay: 0.2 } },
  { initial: { x: "150%", y: "-80%", rotate: 25 }, transition: { delay: 0.4 } },
  { initial: { x: "-120%", y: "120%", rotate: 45 }, transition: { delay: 0.6 } },
  { initial: { x: "180%", y: "90%", rotate: -20 }, transition: { delay: 0.8 } },
  { initial: { x: "0%", y: "-200%", rotate: 0 }, transition: { delay: 0.5 } },
  { initial: { x: "100%", y: "150%", rotate: 10 }, transition: { delay: 0.3 } },
  { initial: { x: "-180%", y: "-50%", rotate: -15 }, transition: { delay: 0.7 } },
  { initial: { x: "150%", y: "180%", rotate: 35 }, transition: { delay: 0.9 } },
];


type ImageStatus = 'pending' | 'done' | 'error';
interface GeneratedImage {
    status: ImageStatus;
    url?: string;
    error?: string;
}

const primaryButtonClasses = "font-permanent-marker text-xl text-center text-black bg-yellow-400 py-3 px-8 rounded-sm transform transition-transform duration-200 hover:scale-105 hover:-rotate-2 hover:bg-yellow-300 shadow-[2px_2px_0px_2px_rgba(0,0,0,0.2)]";
const secondaryButtonClasses = "font-permanent-marker text-xl text-center text-white bg-white/10 backdrop-blur-sm border-2 border-white/80 py-3 px-8 rounded-sm transform transition-transform duration-200 hover:scale-105 hover:rotate-2 hover:bg-white hover:text-black";


const getRockPrompt = (style: string): string => {
    const basePrompt = `Photorealistic rock-and-roll photoshoot of the person in the photo.
    CRITICAL INSTRUCTION: The person's face, hair, and all identifying features in the generated image MUST be an identical, photorealistic match to the original photo. The identity of the person must be perfectly preserved without any changes. This is the most important rule.
    OUTFIT: A classic rock-and-roll outfit. Think vintage band t-shirt (AC/DC inspired, but no logos), worn leather jacket, ripped denim jeans.`;

    const styleMap: Record<string, { details: string; song: string; }> = {
        'Backstage Grit': {
            details: 'BACKGROUND: A gritty, dimly-lit backstage area of a rock concert. Exposed brick, equipment cases, and a bit of haze in the air. Moody, atmospheric lighting.',
            song: 'Back in Black'
        },
        'Stage Thunder': {
            details: 'BACKGROUND: On a massive concert stage, facing the crowd (which is a blur of lights). Dramatic, colorful stage lighting with spotlights and smoke effects. High energy.',
            song: 'Thunderstruck'
        },
        'Highway to Art': {
            details: 'BACKGROUND: A vibrant, graffiti-covered alleyway in a city at dusk. Neon signs in the background. The style should be edgy and artistic, like a rock album cover.',
            song: 'Highway to Hell'
        },
        'High Voltage': {
            details: 'BACKGROUND: An epic, stormy landscape with dark clouds and flashes of lightning in the distance, suggesting immense power and energy. The person should look defiant and powerful.',
            song: 'High Voltage'
        },
        'Sunset Rider': {
            details: 'BACKGROUND: Riding a classic chopper motorcycle on a deserted desert highway at sunset. The sky is a fiery orange and purple. Lens flare from the setting sun.',
            song: 'Ride On'
        },
        'Jailbreak': {
            details: 'BACKGROUND: Explosively breaking through a crumbling brick wall. Dust and debris are flying through the air. Intense, action-packed scene.',
            song: 'Jailbreak'
        },
        "Rock 'n' Roll Train": {
            details: "BACKGROUND: Standing on the cowcatcher of a powerful, old-fashioned steam train at night. Smoke is billowing, and the train's headlamp cuts through the darkness.",
            song: "Rock 'n' Roll Train"
        },
        'Cannon Salute': {
            details: "BACKGROUND: On a stage flanked by large, smoking cannons, just after they've fired. A dramatic and powerful scene inspired by an epic rock concert finale.",
            song: 'For Those About to Rock'
        }
    };

    const styleInfo = styleMap[style];
    if (!styleInfo) return basePrompt;

    const textOverlayPrompt = `TEXT OVERLAY: In the top-right corner, add the song title "${styleInfo.song}". The text should be integrated into the image, not just a simple overlay. Use a distressed, stencil, or gothic-style font that fits the rock-and-roll theme.`;

    return `${basePrompt}\n${styleInfo.details}\n${textOverlayPrompt}`;
};

function App() {
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [generatedImages, setGeneratedImages] = useState<Record<string, GeneratedImage>>({});
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);
    const [appState, setAppState] = useState<'idle' | 'image-uploaded' | 'generating' | 'results-shown'>('idle');
    
    const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onloadend = () => {
                setUploadedImage(reader.result as string);
                setAppState('image-uploaded');
                setGeneratedImages({}); // Clear previous results
            };
            reader.readAsDataURL(file);
        }
    };

    const handleGenerateClick = async () => {
        if (!uploadedImage) return;

        setIsLoading(true);
        setAppState('generating');
        
        const initialImages: Record<string, GeneratedImage> = {};
        STYLE_VARIATIONS.forEach(style => {
            initialImages[style] = { status: 'pending' };
        });
        setGeneratedImages(initialImages);

        const concurrencyLimit = 2; // Process two styles at a time
        const stylesQueue = [...STYLE_VARIATIONS];

        const processStyle = async (style: string) => {
            try {
                const prompt = getRockPrompt(style);
                const resultUrl = await generateRockImage(uploadedImage, prompt);
                setGeneratedImages(prev => ({
                    ...prev,
                    [style]: { status: 'done', url: resultUrl },
                }));
            } catch (err) {
                const errorMessage = err instanceof Error ? err.message : "An unknown error occurred.";
                setGeneratedImages(prev => ({
                    ...prev,
                    [style]: { status: 'error', error: errorMessage },
                }));
                console.error(`Failed to generate image for ${style}:`, err);
            }
        };

        const workers = Array(concurrencyLimit).fill(null).map(async () => {
            while (stylesQueue.length > 0) {
                const style = stylesQueue.shift();
                if (style) {
                    await processStyle(style);
                }
            }
        });

        await Promise.all(workers);

        setIsLoading(false);
        setAppState('results-shown');
    };

    const handleRegenerateStyle = async (style: string) => {
        if (!uploadedImage) return;

        if (generatedImages[style]?.status === 'pending') {
            return;
        }
        
        console.log(`Regenerating image for ${style}...`);

        setGeneratedImages(prev => ({
            ...prev,
            [style]: { status: 'pending' },
        }));

        try {
            const prompt = getRockPrompt(style);
            const resultUrl = await generateRockImage(uploadedImage, prompt);
            setGeneratedImages(prev => ({
                ...prev,
                [style]: { status: 'done', url: resultUrl },
            }));
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : "An unknown error occurred.";
            setGeneratedImages(prev => ({
                ...prev,
                [style]: { status: 'error', error: errorMessage },
            }));
            console.error(`Failed to regenerate image for ${style}:`, err);
        }
    };
    
    const handleReset = () => {
        setUploadedImage(null);
        setGeneratedImages({});
        setAppState('idle');
    };

    const handleDownloadIndividualImage = (style: string) => {
        const image = generatedImages[style];
        if (image?.status === 'done' && image.url) {
            const link = document.createElement('a');
            link.href = image.url;
            link.download = `acdc-my-style-${style.replace(/[^a-zA-Z0-9]/g, '-')}.jpg`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    const handleDownloadAlbum = async () => {
        setIsDownloading(true);
        try {
            // FIX: Explicitly typed the `image` parameter in the `filter` and `reduce` callbacks
            // to `GeneratedImage` to fix a TypeScript error where it was incorrectly inferred as `unknown`.
            const imageData = Object.entries(generatedImages)
                .filter(([, image]: [string, GeneratedImage]) => image.status === 'done' && image.url)
                .reduce((acc, [style, image]: [string, GeneratedImage]) => {
                    acc[style] = image.url!;
                    return acc;
                }, {} as Record<string, string>);

            if (Object.keys(imageData).length === 0) {
                alert("No images have been generated yet!");
                return;
            }

            const albumDataUrl = await createAlbumPage(imageData);

            const link = document.createElement('a');
            link.href = albumDataUrl;
            link.download = 'acdc-my-style-album.jpg';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

        } catch (error) {
            console.error("Failed to create or download album:", error);
            alert("Sorry, there was an error creating your album. Please try again.");
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <main className="bg-black text-neutral-200 min-h-screen w-full flex flex-col items-center justify-center p-4 pb-24 overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-full bg-grid-white/[0.05]"></div>
            
            <div className="z-10 flex flex-col items-center justify-center w-full h-full flex-1 min-h-0">
                <div className="text-center mb-10">
                    <h1 className="text-6xl md:text-8xl font-caveat font-bold text-neutral-100">ACDC My Style</h1>
                    <p className="font-permanent-marker text-neutral-300 mt-2 text-xl tracking-wide">Transform your photo into a rock legend.</p>
                </div>

                {appState === 'idle' && (
                     <div className="relative flex flex-col items-center justify-center w-full">
                        {GHOST_POLAROIDS_CONFIG.map((config, index) => (
                             <motion.div
                                key={index}
                                className="absolute w-80 h-[26rem] rounded-md p-4 bg-neutral-100/10 blur-sm"
                                initial={config.initial}
                                animate={{
                                    x: "0%", y: "0%", rotate: (Math.random() - 0.5) * 20,
                                    scale: 0,
                                    opacity: 0,
                                }}
                                transition={{
                                    ...config.transition,
                                    ease: "circOut",
                                    duration: 2,
                                }}
                            />
                        ))}
                        <motion.div
                             initial={{ opacity: 0, scale: 0.8 }}
                             animate={{ opacity: 1, scale: 1 }}
                             transition={{ delay: 2, duration: 0.8, type: 'spring' }}
                             className="flex flex-col items-center"
                        >
                            <label htmlFor="file-upload" className="cursor-pointer group transform hover:scale-105 transition-transform duration-300">
                                 <PolaroidCard 
                                     caption="Click to Rock"
                                     status="done"
                                 />
                            </label>
                            <input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg, image/webp" onChange={handleImageUpload} />
                            <p className="mt-8 font-permanent-marker text-neutral-500 text-center max-w-xs text-lg">
                                Click the polaroid to upload your photo and become a rockstar.
                            </p>
                        </motion.div>
                    </div>
                )}

                {appState === 'image-uploaded' && uploadedImage && (
                    <div className="flex flex-col items-center gap-6">
                         <PolaroidCard 
                            imageUrl={uploadedImage} 
                            caption="Your Photo" 
                            status="done"
                         />
                         <div className="flex items-center gap-4 mt-4">
                            <button onClick={handleReset} className={secondaryButtonClasses}>
                                Different Photo
                            </button>
                            <button onClick={handleGenerateClick} className={primaryButtonClasses}>
                                Rock My Photo!
                            </button>
                         </div>
                    </div>
                )}

                {(appState === 'generating' || appState === 'results-shown') && (
                     <>
                        <div className="w-full max-w-7xl grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-8 px-4 mt-4">
                            {STYLE_VARIATIONS.map((style) => (
                                <div key={style} className="flex justify-center">
                                    <PolaroidCard
                                        caption={style}
                                        status={generatedImages[style]?.status || 'pending'}
                                        imageUrl={generatedImages[style]?.url}
                                        error={generatedImages[style]?.error}
                                        onRegenerate={handleRegenerateStyle}
                                        onDownload={handleDownloadIndividualImage}
                                    />
                                </div>
                            ))}
                        </div>

                         <div className="h-20 mt-8 flex items-center justify-center">
                            {appState === 'results-shown' && (
                                <div className="flex flex-col sm:flex-row items-center gap-4">
                                    <button 
                                        onClick={handleDownloadAlbum} 
                                        disabled={isDownloading} 
                                        className={`${primaryButtonClasses} disabled:opacity-50 disabled:cursor-not-allowed`}
                                    >
                                        {isDownloading ? 'Creating Album...' : 'Download All'}
                                    </button>
                                    <button onClick={handleReset} className={secondaryButtonClasses}>
                                        Start Over
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
            <Footer />
        </main>
    );
}

export default App;
