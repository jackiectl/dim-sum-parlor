import AudioManager from './AudioManager';
import * as THREE from 'three';
import UIEventBus from '../UI/EventBus';
import { Vector3 } from 'three';

export class AudioSource {
    manager: AudioManager;

    constructor(manager: AudioManager) {
        this.manager = manager;
    }

    update() {}
}
export class ComputerAudio extends AudioSource {
    lastKey: string;

    constructor(manager: AudioManager) {
        super(manager);

        document.addEventListener('mousedown', (event) => {
            // @ts-ignore
            if (event.inComputer) {
                this.manager.playAudio('mouseDown', {
                    volume: 0.8,
                    position: new THREE.Vector3(800, -300, 1200),
                });
            }
        });

        document.addEventListener('mouseup', (event) => {
            // @ts-ignore
            if (event.inComputer) {
                this.manager.playAudio('mouseUp', {
                    volume: 0.8,
                    position: new THREE.Vector3(800, -300, 1200),
                });
            }
        });

        document.addEventListener('keyup', (event) => {
            // @ts-ignore
            if (event.inComputer) {
                this.lastKey = '';
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key.includes('_AUTO_')) {
                this.manager.playAudio('ccType', {
                    volume: 0.1,
                    randDetuneScale: 0,
                    pitch: 20,
                });
                return;
            }
            if (this.lastKey === event.key) return;
            this.lastKey = event.key;

            // @ts-ignore
            if (event.inComputer) {
                this.manager.playAudio('keyboardKeydown', {
                    volume: 0.8,
                    position: new THREE.Vector3(-300, -400, 1200),
                });
            }
        });
    }
}

export class AmbienceAudio extends AudioSource {
    poolKey: string;

    constructor(manager: AudioManager) {
        super(manager);
        UIEventBus.on('loadingScreenDone', () => {
            this.poolKey = this.manager.playAudio('music', {
                volume: 0.3,
                loop: true,
                randDetuneScale: 0,
                filter: {
                    type: 'lowpass',
                    frequency: 8000,
                },
            });
            // The boot chime landed 7 dB over the loop, and 17 dB over it once you
            // leaned into the monitor — loud, then gone. Both now meet at the
            // midpoint of where they were (-32 dBFS as heard); the gains are solved
            // from each file's own rms, not guessed.
            this.manager.playAudio('startup', {
                volume: 0.27,
                randDetuneScale: 0,
            });
        });
    }

    mapValues(
        input: number,
        input_start: number,
        input_end: number,
        output_start: number,
        output_end: number
    ) {
        return (
            output_start +
            ((output_end - output_start) / (input_end - input_start)) *
                (input - input_start)
        );
    }

    update() {
        const cameraPosition =
            this.manager.application.camera.instance.position;
        const y = cameraPosition.y;
        const x = cameraPosition.x;
        const z = cameraPosition.z;

        // calculate distance to origin
        const distance = Math.sqrt(x * x + y * y + z * z);

        // Lean into the monitor and the music dulls and drops back, the way music
        // does when you stop listening to it and start reading. Pull away and the
        // room opens up again. Upstream drove the filter to near-zero here, which
        // is what turned the bed into a hum.
        //
        // The loop is a beat now, not a pad: it carries its own low end and asks for
        // more attention, so it sits lower and the near-monitor cutoff stays above
        // the mud.
        const freq = this.mapValues(distance, 1200, 10000, 1400, 15000);
        const volume = this.mapValues(distance, 1200, 10000, 0.2, 0.3);

        this.manager.setAudioFilterFrequency(
            this.poolKey,
            Math.min(Math.max(freq, 1200), 16000)
        );
        // Still ducks when you lean in, but shallower — enough to get out of the
        // way of reading, not so much that the room goes silent.
        this.manager.setAudioVolume(
            this.poolKey,
            Math.min(Math.max(volume, 0.18), 0.3)
        );
    }
}
