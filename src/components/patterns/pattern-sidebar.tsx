"use client";

import {
	ChevronDown,
	ChevronUp,
	Cloud,
	Library,
	Loader2,
	RefreshCw,
	Save,
	Search,
	Sparkles,
	Trash2,
	Wand2,
} from "lucide-react";
import { useState } from "react";
import { usePatternContext } from "@/components/patterns/pattern-context";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useYoursWallet } from "@/hooks/use-yours-wallet";
import {
	FEATURED_HERO_PATTERNS,
	GEO_GENERATORS,
	HERO_PATTERNS,
} from "@/lib/pattern-engine";
import { getGeoGeneratorLabel } from "@/lib/pattern-sources/geopattern-adapter";
import { getHeroPatternLabel } from "@/lib/pattern-sources/heropattern-adapter";
import { getStorageLimits } from "@/lib/storage/tier-limits";
import { cn } from "@/lib/utils";

export function PatternSidebar() {
	const {
		params,
		result,
		setSource,
		setGeoGenerator,
		setHeroPattern,
		updateParam,
		updateAnimation,
		generateAI,
		isGenerating,
		uiState,
		// Cloud storage
		cloudDrafts,
		isLoadingCloud,
		isCloudEnabled,
		cloudUsage,
		saveDraft,
		deleteDraft,
		loadDraft,
		refreshCloudDrafts,
	} = usePatternContext();
	const { hasPrismPass } = useYoursWallet();

	const [aiPrompt, setAiPrompt] = useState("");
	const [heroSearch, setHeroSearch] = useState("");
	const [showAllHero, setShowAllHero] = useState(false);
	const [appearanceOpen, setAppearanceOpen] = useState(true);
	const [animationOpen, setAnimationOpen] = useState(false);
	const [draftsOpen, setDraftsOpen] = useState(false);
	const [isSaving, setIsSaving] = useState(false);

	const handleSaveDraft = async () => {
		setIsSaving(true);
		await saveDraft();
		setIsSaving(false);
	};

	// Filter hero patterns
	const filteredHeroPatterns = heroSearch
		? HERO_PATTERNS.filter((p) =>
				getHeroPatternLabel(p).toLowerCase().includes(heroSearch.toLowerCase()),
			)
		: showAllHero
			? [...HERO_PATTERNS]
			: FEATURED_HERO_PATTERNS;

	return (
		<div className="w-80 border-r bg-background/95 backdrop-blur flex flex-col h-full overflow-hidden">
			{/* Source Tabs */}
			<Tabs
				value={uiState.activeTab}
				onValueChange={(v) => setSource(v as "geopattern" | "hero" | "ai")}
				className="flex flex-col h-full min-h-0"
			>
				<div className="p-4 border-b shrink-0">
					<TabsList className="w-full grid grid-cols-3">
						<TabsTrigger value="geopattern" className="gap-1.5">
							<Sparkles className="h-3.5 w-3.5" />
							<span className="hidden sm:inline">Generate</span>
						</TabsTrigger>
						<TabsTrigger value="hero" className="gap-1.5">
							<Library className="h-3.5 w-3.5" />
							<span className="hidden sm:inline">Library</span>
						</TabsTrigger>
						<TabsTrigger value="ai" className="gap-1.5">
							<Wand2 className="h-3.5 w-3.5" />
							<span className="hidden sm:inline">AI</span>
						</TabsTrigger>
					</TabsList>
				</div>

				<ScrollArea className="flex-1 min-h-0">
					{/* GeoPattern Tab */}
					<TabsContent value="geopattern" className="m-0 p-4 space-y-4">
						<div>
							<Label className="text-xs text-muted-foreground mb-2 block">
								Pattern Type
							</Label>
							<div className="grid grid-cols-4 gap-2">
								{GEO_GENERATORS.map((gen) => (
									<button
										type="button"
										key={gen}
										onClick={() => setGeoGenerator(gen)}
										className={cn(
											"aspect-square rounded-md border p-2 text-[10px] leading-tight transition-colors hover:bg-muted",
											params.geoGenerator === gen &&
												"border-primary bg-primary/10",
										)}
									>
										{getGeoGeneratorLabel(gen)}
									</button>
								))}
							</div>
						</div>

						<div>
							<Label className="text-xs text-muted-foreground mb-2 block">
								Seed
							</Label>
							<Input
								aria-label="Pattern seed"
								value={params.geoSeed}
								onChange={(e) => updateParam("geoSeed", e.target.value)}
								placeholder="Enter seed text..."
								className="text-sm"
							/>
							<p className="text-[10px] text-muted-foreground mt-1">
								Same seed = same pattern
							</p>
						</div>
					</TabsContent>

					{/* Hero Patterns Tab */}
					<TabsContent value="hero" className="m-0 p-4 space-y-4">
						<div className="relative">
							<Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
							<Input
								aria-label="Search patterns"
								value={heroSearch}
								onChange={(e) => setHeroSearch(e.target.value)}
								placeholder="Search 87 patterns..."
								className="pl-9 text-sm"
							/>
						</div>

						<div className="grid grid-cols-3 gap-2">
							{filteredHeroPatterns.map((pattern) => (
								<button
									type="button"
									key={pattern}
									onClick={() => setHeroPattern(pattern)}
									className={cn(
										"rounded-md border p-2 text-[10px] leading-tight transition-colors hover:bg-muted text-left",
										params.heroPattern === pattern &&
											"border-primary bg-primary/10",
									)}
								>
									{getHeroPatternLabel(pattern)}
								</button>
							))}
						</div>

						{!heroSearch && !showAllHero && (
							<Button
								variant="ghost"
								size="sm"
								className="w-full"
								onClick={() => setShowAllHero(true)}
							>
								Show all 87 patterns
								<ChevronDown data-icon="inline-end" className="ml-2 h-3 w-3" />
							</Button>
						)}
						{showAllHero && !heroSearch && (
							<Button
								variant="ghost"
								size="sm"
								className="w-full"
								onClick={() => setShowAllHero(false)}
							>
								Show featured only
								<ChevronUp data-icon="inline-end" className="ml-2 h-3 w-3" />
							</Button>
						)}
					</TabsContent>

					{/* AI Tab */}
					<TabsContent value="ai" className="m-0 p-4 space-y-4">
						<div>
							<Label className="text-xs text-muted-foreground mb-2 block">
								Describe your pattern
							</Label>
							<textarea
								aria-label="Pattern generation prompt"
								value={aiPrompt}
								onChange={(e) => setAiPrompt(e.target.value)}
								placeholder="A geometric pattern with interlocking hexagons..."
								className="w-full min-h-24 rounded-md border bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
							/>
						</div>
						<Button
							className="w-full"
							onClick={() => generateAI(aiPrompt)}
							disabled={isGenerating || !aiPrompt.trim()}
						>
							{isGenerating ? (
								<>
									<Loader2
										data-icon="inline-start"
										className="mr-2 h-4 w-4 animate-spin"
									/>
									Generating...
								</>
							) : (
								<>
									<Wand2 data-icon="inline-start" className="mr-2 h-4 w-4" />
									Generate with AI
								</>
							)}
						</Button>
						<p className="text-[10px] text-muted-foreground text-center">
							AI generates unique SVG patterns from your description
						</p>
					</TabsContent>

					<Separator className="my-2" />

					{/* Appearance Controls */}
					<Collapsible
						open={appearanceOpen}
						onOpenChange={setAppearanceOpen}
						className="px-4"
					>
						<CollapsibleTrigger className="flex items-center justify-between w-full py-2">
							<span className="text-sm font-medium">Appearance</span>
							{appearanceOpen ? (
								<ChevronUp className="h-4 w-4" />
							) : (
								<ChevronDown className="h-4 w-4" />
							)}
						</CollapsibleTrigger>
						<CollapsibleContent className="space-y-4 pb-4">
							<div>
								<div className="flex items-center justify-between mb-2">
									<Label className="text-xs text-muted-foreground">
										Foreground
									</Label>
									<Input
										aria-label="Pattern foreground color"
										type="color"
										value={params.foregroundColor}
										onChange={(e) =>
											updateParam("foregroundColor", e.target.value)
										}
										className="w-8 h-8 p-0 border-0"
									/>
								</div>
							</div>

							<div>
								<div className="flex items-center justify-between mb-2">
									<Label className="text-xs text-muted-foreground">
										Background
									</Label>
									<Input
										aria-label="Pattern background color"
										type="color"
										value={params.backgroundColor}
										onChange={(e) =>
											updateParam("backgroundColor", e.target.value)
										}
										className="w-8 h-8 p-0 border-0"
									/>
								</div>
							</div>

							<div>
								<div className="flex items-center justify-between mb-2">
									<Label className="text-xs text-muted-foreground">
										Opacity
									</Label>
									<span className="text-xs text-muted-foreground">
										{params.opacity}%
									</span>
								</div>
								<Slider
									aria-label="Pattern opacity"
									value={[params.opacity]}
									onValueChange={([v]) => updateParam("opacity", v)}
									min={10}
									max={100}
									step={5}
								/>
							</div>

							<div>
								<div className="flex items-center justify-between mb-2">
									<Label className="text-xs text-muted-foreground">Scale</Label>
									<span className="text-xs text-muted-foreground">
										{params.scale}px
									</span>
								</div>
								<Slider
									aria-label="Pattern scale"
									value={[params.scale]}
									onValueChange={([v]) => updateParam("scale", v)}
									min={20}
									max={300}
									step={10}
								/>
							</div>
						</CollapsibleContent>
					</Collapsible>

					<Separator className="my-2" />

					{/* Animation Controls */}
					<Collapsible
						open={animationOpen}
						onOpenChange={setAnimationOpen}
						className="px-4 pb-4"
					>
						<CollapsibleTrigger className="flex items-center justify-between w-full py-2">
							<span className="text-sm font-medium">Animation</span>
							{animationOpen ? (
								<ChevronUp className="h-4 w-4" />
							) : (
								<ChevronDown className="h-4 w-4" />
							)}
						</CollapsibleTrigger>
						<CollapsibleContent className="space-y-4 pb-4">
							<div className="flex items-center justify-between">
								<Label className="text-xs text-muted-foreground">Rotate</Label>
								<Switch
									aria-label="Rotate animation"
									checked={params.animation.rotate?.enabled ?? false}
									onCheckedChange={(checked) =>
										updateAnimation("rotate", {
											...params.animation.rotate,
											enabled: checked,
										})
									}
								/>
							</div>

							<div className="flex items-center justify-between">
								<Label className="text-xs text-muted-foreground">
									Scale Pulse
								</Label>
								<Switch
									aria-label="Scale pulse animation"
									checked={params.animation.scale?.enabled ?? false}
									onCheckedChange={(checked) =>
										updateAnimation("scale", {
											...params.animation.scale,
											enabled: checked,
										})
									}
								/>
							</div>

							<div className="flex items-center justify-between">
								<Label className="text-xs text-muted-foreground">
									Opacity Fade
								</Label>
								<Switch
									aria-label="Opacity fade animation"
									checked={params.animation.opacity?.enabled ?? false}
									onCheckedChange={(checked) =>
										updateAnimation("opacity", {
											...params.animation.opacity,
											enabled: checked,
										})
									}
								/>
							</div>

							<div className="flex items-center justify-between">
								<Label className="text-xs text-muted-foreground">
									Translate
								</Label>
								<Switch
									aria-label="Translate animation"
									checked={params.animation.translate?.enabled ?? false}
									onCheckedChange={(checked) =>
										updateAnimation("translate", {
											...params.animation.translate,
											enabled: checked,
										})
									}
								/>
							</div>
						</CollapsibleContent>
					</Collapsible>

					<Separator className="my-2" />

					{/* Cloud Drafts Section */}
					<Collapsible
						open={draftsOpen}
						onOpenChange={setDraftsOpen}
						className="px-4 pb-4"
					>
						<CollapsibleTrigger className="flex items-center justify-between w-full py-2">
							<div className="flex items-center gap-2">
								<Cloud className="h-4 w-4" />
								<span className="text-sm font-medium">My Drafts</span>
								{isCloudEnabled && cloudUsage && (
									<span className="text-xs text-muted-foreground">
										({cloudUsage.count}/
										{getStorageLimits(hasPrismPass).draftsPerType})
									</span>
								)}
							</div>
							{draftsOpen ? (
								<ChevronUp className="h-4 w-4" />
							) : (
								<ChevronDown className="h-4 w-4" />
							)}
						</CollapsibleTrigger>
						<CollapsibleContent className="space-y-3 pb-4">
							{/* Save Button */}
							{result?.svg && (
								<Button
									variant="outline"
									size="sm"
									className="w-full"
									onClick={handleSaveDraft}
									disabled={isSaving || !isCloudEnabled}
								>
									{isSaving ? (
										<>
											<Loader2
												data-icon="inline-start"
												className="mr-2 h-3 w-3 animate-spin"
											/>
											Saving...
										</>
									) : (
										<>
											<Save data-icon="inline-start" className="mr-2 h-3 w-3" />
											Save to Cloud
										</>
									)}
								</Button>
							)}

							{!isCloudEnabled && (
								<p className="text-xs text-muted-foreground text-center py-2">
									Connect wallet to save drafts
								</p>
							)}

							{isCloudEnabled && isLoadingCloud && (
								<div className="flex items-center justify-center py-4">
									<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
								</div>
							)}

							{isCloudEnabled &&
								!isLoadingCloud &&
								cloudDrafts.length === 0 && (
									<p className="text-xs text-muted-foreground text-center py-2">
										No saved patterns yet
									</p>
								)}

							{isCloudEnabled && cloudDrafts.length > 0 && (
								<div className="space-y-2">
									<div className="flex items-center justify-between">
										<span className="text-xs text-muted-foreground">
											{cloudDrafts.length} saved pattern
											{cloudDrafts.length !== 1 ? "s" : ""}
										</span>
										<Button
											aria-label="Refresh saved patterns"
											variant="ghost"
											size="sm"
											className="h-6 w-6 p-0"
											onClick={refreshCloudDrafts}
										>
											<RefreshCw className="h-3 w-3" />
										</Button>
									</div>
									<div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
										{cloudDrafts.map((draft) => (
											<div
												key={draft.id}
												className="group relative aspect-square rounded-md border bg-muted/50 cursor-pointer hover:border-primary transition-colors overflow-hidden"
											>
												<button
													aria-label={`Load ${draft.name}`}
													className="absolute inset-0 z-10 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
													onClick={() => loadDraft(draft)}
													type="button"
												/>
												{draft.svg && (
													<div
														className="absolute inset-0"
														style={{
															backgroundColor: params.backgroundColor,
														}}
													>
														<div
															className="absolute inset-0"
															style={{
																backgroundColor: params.foregroundColor,
																opacity: 0.5,
																maskImage: `url("data:image/svg+xml,${encodeURIComponent(draft.svg.replace(/currentColor/gi, "#ffffff"))}")`,
																WebkitMaskImage: `url("data:image/svg+xml,${encodeURIComponent(draft.svg.replace(/currentColor/gi, "#ffffff"))}")`,
																maskSize: "40px 40px",
																WebkitMaskSize: "40px 40px",
																maskRepeat: "repeat",
																WebkitMaskRepeat: "repeat",
															}}
														/>
													</div>
												)}
												<button
													aria-label={`Delete ${draft.name}`}
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														deleteDraft(draft.id);
													}}
													className="absolute top-1 right-1 z-20 p-1 rounded bg-background/80 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity"
												>
													<Trash2 className="h-3 w-3 text-destructive" />
												</button>
												<div className="absolute bottom-0 left-0 right-0 px-1 py-0.5 bg-background/80 text-[9px] truncate">
													{draft.name}
												</div>
											</div>
										))}
									</div>
								</div>
							)}
						</CollapsibleContent>
					</Collapsible>
				</ScrollArea>
			</Tabs>
		</div>
	);
}
