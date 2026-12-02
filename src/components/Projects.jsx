import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FolderGit2, X, Maximize2, Crosshair, Cpu, Wrench, Box, Play } from "lucide-react";
import A1 from "../assets/A1.jpeg";
import sc4 from "../assets/sc4.jpeg";
import car1_g from "../assets/car1_g.jpeg";
import ZA from "../assets/ZA.webp";
import dicomMesh from "../assets/dicom-mesh.webp";
import { GithubIcon } from "./GithubIcon";

const ProjectImage = ({ src, alt, className, loading }) => {
    const [isLoaded, setIsLoaded] = useState(false);
    return (
        <>
            {!isLoaded && <div className="absolute inset-0 z-0 bg-white/5 animate-pulse rounded-xl"></div>}
            <img 
                src={src} 
                alt={alt} 
                loading={loading}
                onLoad={() => setIsLoaded(true)}
                style={{ imageRendering: 'auto', transitionProperty: 'opacity, transform', transitionDuration: '700ms' }}
                className={`${className} ${isLoaded ? 'opacity-100' : 'opacity-0'} relative z-10`}
            />
        </>
    );
};
const bentoProjects = [
    {
        id: "p1",
        title: "Bionic & Prosthetic Hand",
        role: "Team Leader & Lead Designer",
        summary: "EEG-controlled prosthetic hand, with a live machine-learning demo of its brain-signal controller.",
        description: "Spearheaded the design and assembly of a low-cost prosthetic hand controlled by EEG (brain) signals. Focused on restoring independence through biomechanical innovation and accessible technology.",
        achievements: [
            "Developed responsive EEG-based control algorithms for natural hand mimicking.",
            "Optimized for 3D printing to reduce manufacturing costs by 70%.",
            "Presented formal technical proposal for biomechanical innovation.",
            "Built NeuroGrip, a software version of the controller: a neural network decodes single-channel EEG (blinks, jaw clench, alpha waves) into grip commands in ~250 ms, with closed-loop force feedback so fragile objects aren't crushed."
        ],
        objectives: "Provide an accessible, lightweight prosthetic solution for amputees. Focus on lowering manufacturing costs using 3D printing while ensuring high responsiveness and natural mimicking of human hand biomechanics.",
        specs: "Controlled via a non-invasive EEG headset sensor. Structured with custom 3D-printed materials for extended wearable comfort, integrated with advanced signal processing.",
        tech: ["EEG", "Machine Learning", "Brain-Computer Interface", "3D Printing", "C/C++", "Biomechanics"],
        image: ZA,
        modalImage: A1,
        demo: "/neurogrip/",
        github: "https://github.com/ZiadEid-dev/neurogrip",
        spanClass: "md:col-span-2 lg:col-span-2 md:row-span-2", 
        icon: <Cpu size={24} />,
    },
    {
        id: "p2",
        title: "Autonomous Mine Detector",
        summary: "Unmanned ATmega32 vehicle for intelligent landmine detection and clearing.",
        description: "An ATmega32-powered autonomous vehicle equipped with metal detectors and ultrasonic sensors for safe, unmanned landmine clearing.",
        achievements: [
            "Implemented real-time obstacle avoidance using ultrasonic array logic.",
            "Engineered H-Bridge motor driver integration for rugged field mobility.",
            "Optimized pathfinding algorithms for systematic area coverage."
        ],
        objectives: "Eliminate human risk in mine-clearing operations by deploying an autonomous sweep vehicle capable of intelligent pathfinding and hidden threat detection.",
        specs: "Utilizes ATmega32 microcontroller, ultrasonic sensor arrays for avoidance, and electromagnetic induction loops for threat detection.",
        tech: ["ATmega32", "Ultrasonic Sensors", "H-Bridge", "Embedded C"],
        image: sc4,
        spanClass: "md:col-span-1 lg:col-span-1 md:row-span-1", 
        icon: <Crosshair size={24} />,
    },
    {
        id: "p3",
        title: "EVER",
        role: "Embedded Systems Team Lead",
        summary: "Electric rally car: STM32 control and telemetry with live driver display, 5-second boost and data logging.",
        description: "Led the Embedded Systems team for the Electric Vehicle Rally (EVER), developing the vehicle's core control and telemetry system on an STM32 Black Pill microcontroller.",
        achievements: [
            "Led the Embedded Systems team, developing the vehicle's core control and telemetry system on an STM32 Black Pill microcontroller.",
            "Engineered real-time driver displays for battery percentage, remaining range (km), speed and battery temperature.",
            "Implemented a 5-second performance boost trigger with cooldown and battery-temperature / charge protection.",
            "Built an onboard data logging system recording live vehicle metrics to microSD for performance analysis."
        ],
        objectives: "Engineer a high-performance, aerodynamically optimized electric racing prototype demonstrating rapid acceleration and sustained battery efficiency.",
        specs: "STM32F401 Black Pill running a non-blocking scheduler: 50 Hz sensing (pack voltage, current, NTC battery temperature, wheel hall sensor), coulomb-counting battery state of charge for the 48V LiFePO4 pack, learned Wh/km range estimation, 20x4 I2C driver display, and 5 Hz CSV logging to microSD. Core logic is unit-tested on PC.",
        tech: ["STM32", "Embedded C++", "Telemetry", "Data Logging", "I2C / SPI", "LiFePO4 BMS"],
        image: car1_g,
        github: "https://github.com/ZiadEid-dev/ever-telemetry",
        spanClass: "md:col-span-1 lg:col-span-1 md:row-span-1",
        icon: <Wrench size={24} />,
    },
    {
        id: "p4",
        title: "DICOM to 3D Mesh",
        role: "Open Source · Python",
        summary: "Turns CT and dental CBCT scans into 3D bone and tooth models ready for printing or CAD.",
        description: "A Python tool that reads a folder of DICOM slices, reconstructs the 3D volume in real-world millimetres, and extracts bone and tooth surfaces as a PLY mesh using Marching Cubes.",
        achievements: [
            "Converts a 512×512×140 CT scan into a 1.5-million-triangle mesh in about 3 seconds.",
            "Handles real scanner exports: files without extensions, multi-frame CBCT, and compressed DICOM.",
            "Calibrates to Hounsfield Units and measures true slice spacing for accurate 3D proportions."
        ],
        specs: "Python with pydicom for DICOM parsing, NumPy for volume processing and scikit-image Marching Cubes for surface extraction. Exports ASCII PLY compatible with MeshLab, Blender and CAD tools.",
        tech: ["Python", "DICOM", "CBCT", "NumPy", "scikit-image", "Marching Cubes"],
        image: dicomMesh,
        imageClass: "aspect-video md:aspect-[32/9]",
        github: "https://github.com/ZiadEid-dev/dicom-to-3d-mesh",
        spanClass: "md:col-span-3 lg:col-span-3 md:row-span-1",
        icon: <Box size={24} />,
    }
];

export const Projects = () => {
    const [selectedProject, setSelectedProject] = useState(null);

    useEffect(() => {
        if (selectedProject) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [selectedProject]);

    return (
        <section id="projects" className="py-24 relative">
            <div className="container mx-auto px-6 max-w-6xl relative z-10">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className="mb-16 text-center"
                >
                    <h2 className="text-3xl md:text-5xl font-bold inline-flex items-center gap-4">
                        <span className="text-accent"><FolderGit2 size={40} /></span>
                        Innovation Showcase
                    </h2>
                    <div className="w-24 h-1.5 bg-accent mx-auto mt-6 rounded-full shadow-[0_0_15px_#38BDF8]"></div>
                </motion.div>

                {/* Dynamic Bento Grid - Glassmorphism Style */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
                    {bentoProjects.map((project, index) => (
                        <motion.div
                            key={project.id}
                            initial={{ opacity: 0, scale: 0.95 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.1, duration: 0.5 }}
                            onClick={() => setSelectedProject(project)}
                            className={`relative overflow-hidden group cursor-pointer rounded-[2rem] bg-[#171F24]/60 backdrop-blur-xl border border-white/10 hover:border-[#38BDF8]/50 hover:shadow-[0_0_30px_-5px_rgba(56,189,248,0.3)] transition-all duration-300 flex flex-col ${project.spanClass}`}
                            role="button"
                            tabIndex={0}
                            aria-label={`View details for ${project.title}`}
                        >
                            {/* Strict Aspect Ratio Image Container */}
                            <div className={`relative w-full ${project.imageClass || "aspect-video"} border-b border-[#38BDF8]/20 bg-[#0B1215] flex items-center justify-center p-4 shadow-[inset_0px_0px_20px_rgba(56,189,248,0.1)]`}>
                                    <ProjectImage 
                                        src={project.image} 
                                        alt={project.title} 
                                        loading={index === 0 ? "eager" : "lazy"}
                                        className="w-full h-full object-contain group-hover:scale-[1.05]"
                                    />
                                
                                <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-md p-2 rounded-full text-white opacity-0 group-hover:opacity-100 transition-all duration-300 group-hover:scale-110 z-10 hidden sm:block">
                                    <Maximize2 size={20} />
                                </div>
                            </div>

                            {/* Clean Text Data Area */}
                            <div className="p-6 md:p-8 flex flex-col flex-1 bg-[#171F24]/80 justify-start">
                                <div className="flex items-start gap-4 mb-4">
                                    <div className="text-[#38BDF8] bg-[#38BDF8]/10 p-3 rounded-2xl border border-[#38BDF8]/20 shadow-inner transform transition-transform duration-300 group-hover:-translate-y-1 mt-1">
                                        {project.icon}
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <h3 className="text-xl md:text-2xl font-bold text-white group-hover:text-accent transition-colors leading-tight">
                                            {project.title}
                                        </h3>
                                        {project.role && (
                                            <span className="inline-block px-2.5 py-1 rounded-md bg-[#38BDF8]/10 border border-[#38BDF8]/30 text-[#38BDF8] text-[10px] md:text-xs font-bold tracking-wider uppercase shadow-sm w-fit">
                                                {project.role}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <p className="text-sm md:text-base text-slate-300 line-clamp-2 leading-relaxed mb-6 font-medium">
                                    {project.summary}
                                </p>
                                {project.demo && (
                                    <a
                                        href={project.demo}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-2 w-fit mb-5 px-3.5 py-2 rounded-xl bg-[#38BDF8] text-[#0B1215] text-sm font-bold hover:shadow-[0_0_20px_#38BDF8] transition-shadow"
                                    >
                                        <Play size={16} /> Try the EEG demo live
                                    </a>
                                )}
                                
                                <div className="flex flex-wrap gap-1.5 mt-auto">
                                    {project.tech.slice(0, 3).map((tech, i) => (
                                        <span key={i} className="text-[10px] font-bold tracking-tight text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/20 px-2 py-0.5 rounded-md uppercase">
                                            {tech}
                                        </span>
                                    ))}
                                    {project.tech.length > 3 && (
                                        <span className="text-[10px] font-bold text-slate-500 px-1 py-0.5">+{project.tech.length - 3}</span>
                                    )}
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* Interactive Modal Portal to escape stacking context */}
                {typeof document !== 'undefined' && createPortal(
                    <AnimatePresence>
                        {selectedProject && (
                            <div className="fixed inset-0 z-[99999] isolate">
                                {/* Backdrop Overlay */}
                                <motion.div 
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    className="fixed inset-0 bg-black/90 backdrop-blur-lg z-[99998]"
                                    onClick={() => setSelectedProject(null)}
                                />

                                {/* Strict Position Centering Wrapper */}
                                <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[99999] w-[95%] md:w-full max-w-6xl flex justify-center items-center pointer-events-none">
                                    {/* Modal Content */}
                                    <motion.div 
                                        initial={{ scale: 0.9, opacity: 0, y: 20 }}
                                        animate={{ scale: 1, opacity: 1, y: 0 }}
                                        exit={{ scale: 0.9, opacity: 0, y: 20 }}
                                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                                        className="bg-[#171F24] border border-[#38BDF8]/30 w-full max-h-[90vh] rounded-[2rem] overflow-hidden shadow-[0_0_50px_-10px_#38BDF8] flex flex-col lg:flex-row relative cursor-default pointer-events-auto"
                                        role="dialog"
                                        aria-modal="true"
                                    >
                                <button 
                                    onClick={() => setSelectedProject(null)}
                                    className="absolute top-4 right-4 z-[9999] bg-black/60 hover:bg-[#38BDF8] text-white p-2.5 rounded-full backdrop-blur-md transition-colors shadow-lg group"
                                    aria-label="Close Modal"
                                >
                                    <X size={24} className="group-hover:rotate-90 transition-transform duration-300" />
                                </button>
                                
                                {/* Responsive Image Wrapper */}
                                <div className="w-full lg:w-1/2 bg-[#0B1215] flex items-center justify-center p-4 border-b lg:border-b-0 lg:border-r border-[#38BDF8]/20 shadow-[inset_0px_0px_30px_rgba(56,189,248,0.1)]">
                                    <ProjectImage 
                                        src={selectedProject.modalImage || selectedProject.image} 
                                        alt={selectedProject.title}
                                        className="w-full h-auto max-w-full object-contain drop-shadow-2xl"
                                    />
                                </div>

                                {/* Text & Data Container */}
                                <div className="lg:w-1/2 p-8 md:p-12 flex flex-col justify-start relative z-10 overflow-y-auto bg-[#171F24] max-h-[70vh] lg:max-h-[90vh]">
                                    <div className="mb-10">
                                        <h3 className="text-3xl md:text-4xl font-black text-white leading-tight mb-4 tracking-tight">
                                            {selectedProject.title}
                                        </h3>
                                        {selectedProject.role && (
                                            <span className="inline-block px-3 py-1 rounded-md bg-[#38BDF8]/10 border border-[#38BDF8]/30 text-[#38BDF8] text-[10px] font-bold tracking-[0.2em] uppercase">
                                                {selectedProject.role}
                                            </span>
                                        )}
                                        {(selectedProject.demo || selectedProject.github) && (
                                            <div className="flex flex-wrap gap-3 mt-6">
                                                {selectedProject.demo && (
                                                    <a
                                                        href={selectedProject.demo}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="btn-primary inline-flex items-center gap-2"
                                                    >
                                                        <Play size={18} />
                                                        Try Live Demo
                                                    </a>
                                                )}
                                                {selectedProject.github && (
                                                    <a
                                                        href={selectedProject.github}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className={`${selectedProject.demo ? "btn-secondary" : "btn-primary"} inline-flex items-center gap-2`}
                                                    >
                                                        <GithubIcon size={20} />
                                                        View Code on GitHub
                                                    </a>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    
                                    <div className="space-y-10 mb-12">
                                        <div>
                                            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-[#38BDF8] mb-4 flex items-center gap-2">
                                                <span className="w-8 h-px bg-accent/30"></span> Overview
                                            </h4>
                                            <p className="text-slate-300 text-lg leading-relaxed font-light italic">
                                                "{selectedProject.summary}"
                                            </p>
                                        </div>

                                        <div>
                                            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-[#38BDF8] mb-4 flex items-center gap-2">
                                                <span className="w-8 h-px bg-accent/30"></span> Key Achievements
                                            </h4>
                                            <ul className="space-y-4">
                                                {selectedProject.achievements?.map((ach, i) => (
                                                    <li key={i} className="text-slate-300 text-sm md:text-base flex items-start gap-4 leading-relaxed group/item">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-accent mt-2 flex-shrink-0 shadow-[0_0_8px_#38BDF8] group-hover/item:scale-125 transition-transform"></span>
                                                        {ach}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                        
                                        <div>
                                            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-[#38BDF8] mb-4 flex items-center gap-2">
                                                <span className="w-8 h-px bg-accent/30"></span> Technical Specs
                                            </h4>
                                            <p className="text-slate-400 text-sm leading-relaxed border-l border-white/10 pl-6 py-1">
                                                {selectedProject.specs}
                                            </p>
                                        </div>
                                    </div>
                                    
                                    <div className="mt-auto pt-8 border-t border-white/5">
                                        <div className="flex flex-wrap gap-2">
                                            {selectedProject.tech.map((tech, i) => (
                                                <span key={i} className="text-[10px] font-bold text-[#38BDF8] bg-[#38BDF8]/5 border border-[#38BDF8]/10 px-3 py-1.5 rounded-md uppercase tracking-wider">
                                                    {tech}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                        </div>
                    )}
                </AnimatePresence>,
                document.body
                )}
            </div>
        </section>
    );
};
