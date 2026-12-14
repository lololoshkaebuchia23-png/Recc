import {
  BATTERY_CRATE_CHANCE,
  BREAKER_PANEL_POS,
  CRATE_SPAWN_SPOTS,
  EXIT_BULKHEAD_POS,
  FUSE_WING_POOLS,
  MAP_HEIGHT,
  MAP_ROWS,
  MAP_WIDTH,
  PATROL_WAYPOINTS,
  PLAYER_SPAWN_GRID,
  SECTORS,
  STALKER_SPAWN_GRID,
  createInitialLockers,
  createInitialNotes,
} from '../game/bunkerMap';
import {
  HARD_FUSES,
  HARD_FUSE_INSTALL_SEC,
  NORMAL_FUSES,
  NORMAL_FUSE_INSTALL_SEC,
} from '../game/survivalRules';
import { Difficulty } from '../game/types';

export interface RobloxAudioAssets {
  /** Optional rbxassetid:// for proximity dread cue (when monster approaches) */
  proximitySoundId: string;
  /** Optional rbxassetid:// for screamer jumpscare audio */
  screamerSoundId: string;
  /** Optional rbxassetid:// for underground bunker ambient hum */
  ambientSoundId: string;
}

export interface RobloxExportOptions {
  placeName: string;
  defaultDifficulty: Difficulty;
  maxPlayers: number;
  audio: RobloxAudioAssets;
}

export const DEFAULT_ROBLOX_AUDIO: RobloxAudioAssets = {
  // Valid placeholder format; user can paste their own uploaded Creator Hub rbxassetid:// IDs
  proximitySoundId: '',
  screamerSoundId: '',
  ambientSoundId: '',
};

export const DEFAULT_ROBLOX_EXPORT_OPTIONS: RobloxExportOptions = {
  placeName: 'КОРПУС-4 — Подземный изолятор',
  defaultDifficulty: 'normal',
  maxPlayers: 4,
  audio: { ...DEFAULT_ROBLOX_AUDIO },
};

/**
 * Sanitizes a user-supplied Roblox asset ID into `rbxassetid://<digits>` or `""`.
 */
export function sanitizeRobloxAssetId(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/^rbxassetid:\/\//i, '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 4 || digits.length > 16) return '';
  return `rbxassetid://${digits}`;
}

function luaStr(s: string): string {
  return JSON.stringify(s);
}

/**
 * Generates ReplicatedStorage.BunkerConfig (ModuleScript) containing the exact
 * 27x23 10-sector map, 8 fuse wing pools, 16 crate spots, 10 lockers, 6 Russian lore notes,
 * and difficulty rules (Normal: 4 fuses / 5s, Hard: 8 fuses / 10s).
 */
export function buildBunkerConfigLuau(options: RobloxExportOptions): string {
  const lockers = createInitialLockers();
  const notes = createInitialNotes();
  const proxId = sanitizeRobloxAssetId(options.audio.proximitySoundId);
  const screamId = sanitizeRobloxAssetId(options.audio.screamerSoundId);
  const ambId = sanitizeRobloxAssetId(options.audio.ambientSoundId);

  const mapRowsLua = MAP_ROWS.map((r) => `\t${luaStr(r)},`).join('\n');

  const sectorsLua = SECTORS.map(
    (s) =>
      `\t{ id = ${luaStr(s.id)}, name = ${luaStr(s.name)}, minGx = ${s.minGx}, maxGx = ${s.maxGx}, minGz = ${s.minGz}, maxGz = ${s.maxGz}, labelGx = ${s.labelGx}, labelGz = ${s.labelGz} },`
  ).join('\n');

  const fusePoolsLua = FUSE_WING_POOLS.map((pool) => {
    const coords = pool.map((c) => `{ gx = ${c.gx}, gz = ${c.gz} }`).join(', ');
    return `\t{ ${coords} },`;
  }).join('\n');

  const cratesLua = CRATE_SPAWN_SPOTS.map(
    (c, idx) =>
      `\t{ id = "crate_${idx + 1}", gx = ${c.gx}, gz = ${c.gz}, ox = ${c.ox.toFixed(2)}, oz = ${c.oz.toFixed(2)}, yaw = ${c.yaw.toFixed(2)} },`
  ).join('\n');

  const lockersLua = lockers
    .map(
      (l) =>
        `\t{ id = ${luaStr(l.id)}, gx = ${l.gx}, gz = ${l.gz}, facingYaw = ${l.facingYaw.toFixed(4)} },`
    )
    .join('\n');

  const notesLua = notes
    .map((n) => {
      const bodyLines = n.body.map((p) => `\t\t\t${luaStr(p)},`).join('\n');
      return `\t{\n\t\tid = ${luaStr(n.id)},\n\t\tnumber = ${luaStr(String(n.number))},\n\t\ttitle = ${luaStr(n.title)},\n\t\tauthor = ${luaStr(n.author)},\n\t\tdate = ${luaStr(n.date)},\n\t\tgx = ${n.gx},\n\t\tgz = ${n.gz},\n\t\tbody = {\n${bodyLines}\n\t\t},\n\t},`;
    })
    .join('\n');

  const patrolLua = PATROL_WAYPOINTS.map((w) => `\t{ gx = ${w.gx}, gz = ${w.gz} },`).join('\n');

  return `-- ReplicatedStorage.BunkerConfig
-- Автоматически сгенерировано для Roblox Studio: «КОРПУС-4» (27x23, 10 секторов)

local BunkerConfig = {}

BunkerConfig.PLACE_NAME = ${luaStr(options.placeName)}
BunkerConfig.DEFAULT_DIFFICULTY = ${luaStr(options.defaultDifficulty)}
BunkerConfig.MAX_PLAYERS = ${Math.max(1, Math.min(8, options.maxPlayers))}

-- Масштаб: 1 метр веб-версии = 3.5 студа Roblox (тайл 12.6 x 12.6, потолок 12.0 студов)
BunkerConfig.STUD_SCALE = 3.5
BunkerConfig.TILE_STUDS = 12.6
BunkerConfig.WALL_HEIGHT = 12.0

BunkerConfig.MAP_WIDTH = ${MAP_WIDTH}
BunkerConfig.MAP_HEIGHT = ${MAP_HEIGHT}

BunkerConfig.DIFFICULTY_RULES = {
	normal = {
		label = "Обычный",
		requiredFuses = ${NORMAL_FUSES},
		installDuration = ${NORMAL_FUSE_INSTALL_SEC},
		stalkerSpeed = 13.5,
		stalkerHuntSpeed = 18.2,
		minBatteryCrates = 5,
		maxBatteryCrates = 10,
	},
	nightmare = {
		label = "Сложный (Кошмар)",
		requiredFuses = ${HARD_FUSES},
		installDuration = ${HARD_FUSE_INSTALL_SEC},
		stalkerSpeed = 15.8,
		stalkerHuntSpeed = 21.4,
		minBatteryCrates = 6,
		maxBatteryCrates = 11,
	},
}

BunkerConfig.BATTERY_CRATE_CHANCE = ${BATTERY_CRATE_CHANCE}
BunkerConfig.BATTERY_RECHARGE = 45
BunkerConfig.JUMPSCARE_DURATION = 3.6

-- Пользовательские звуки (замените на ваши rbxassetid:// из Roblox Creator Hub при желании)
BunkerConfig.AUDIO = {
	proximityId = ${luaStr(proxId)},
	screamerId = ${luaStr(screamId)},
	ambientId = ${luaStr(ambId)},
	screamerPlaybackSpeed = 0.62,
	screamerSubPlaybackSpeed = 0.48,
}

BunkerConfig.PLAYER_SPAWN = { gx = ${PLAYER_SPAWN_GRID.gx}, gz = ${PLAYER_SPAWN_GRID.gz} }
BunkerConfig.STALKER_SPAWN = { gx = ${STALKER_SPAWN_GRID.gx}, gz = ${STALKER_SPAWN_GRID.gz} }
BunkerConfig.BREAKER_GRID = { gx = ${BREAKER_PANEL_POS.gx}, gz = ${BREAKER_PANEL_POS.gz} }
BunkerConfig.EXIT_GRID = { gx = ${EXIT_BULKHEAD_POS.gx}, gz = ${EXIT_BULKHEAD_POS.gz} }

BunkerConfig.MAP_ROWS = {
${mapRowsLua}
}

BunkerConfig.SECTORS = {
${sectorsLua}
}

BunkerConfig.FUSE_WING_POOLS = {
${fusePoolsLua}
}

BunkerConfig.CRATE_SPOTS = {
${cratesLua}
}

BunkerConfig.LOCKERS = {
${lockersLua}
}

BunkerConfig.NOTES = {
${notesLua}
}

BunkerConfig.PATROL_WAYPOINTS = {
${patrolLua}
}

function BunkerConfig.gridToWorld(gx: number, gz: number, y: number?): Vector3
	local t = BunkerConfig.TILE_STUDS
	return Vector3.new(gx * t, y or 0, gz * t)
end

function BunkerConfig.worldToGrid(pos: Vector3): (number, number)
	local t = BunkerConfig.TILE_STUDS
	return math.floor(pos.X / t + 0.5), math.floor(pos.Z / t + 0.5)
end

function BunkerConfig.getTile(gx: number, gz: number): string
	if gz < 0 or gz >= BunkerConfig.MAP_HEIGHT or gx < 0 or gx >= BunkerConfig.MAP_WIDTH then
		return "#"
	end
	local row = BunkerConfig.MAP_ROWS[gz + 1]
	return string.sub(row, gx + 1, gx + 1)
end

function BunkerConfig.getSectorName(gx: number, gz: number): string
	for _, s in ipairs(BunkerConfig.SECTORS) do
		if gx >= s.minGx and gx <= s.maxGx and gz >= s.minGz and gz <= s.maxGz then
			return s.name
		end
	end
	return "КОРПУС-4"
end

return BunkerConfig
`;
}

/**
 * Generates ServerScriptService.Korpus4Server (Script).
 * Drives multiplayer match state, randomized 4/8 fuses, 5s/10s timed breaker installation,
 * 16 grounded searchable crates with hinged lids, 10 hollow lockers with 3D louver slits,
 * swinging doors, 6 field notes, and the grotesque crawling Stalker monster AI.
 */
export function buildServerScriptLuau(): string {
  return `-- ServerScriptService.Korpus4Server
-- Серверная логика «КОРПУС-4» для Roblox (поддержка 1–4+ игроков, 27x23, 10 секторов)

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")

local Config = require(ReplicatedStorage:WaitForChild("BunkerConfig"))
local Remotes = ReplicatedStorage:WaitForChild("Korpus4Remotes")

local StateEvent = Remotes:WaitForChild("GameStateEvent") :: RemoteEvent
local ActionEvent = Remotes:WaitForChild("PlayerActionEvent") :: RemoteEvent
local JumpscareEvent = Remotes:WaitForChild("JumpscareEvent") :: RemoteEvent
local NoteEvent = Remotes:WaitForChild("NoteEvent") :: RemoteEvent

-- Настройка мрачной атмосферы подземного изолятора
Lighting.ClockTime = 0
Lighting.Brightness = 0.25
Lighting.GlobalShadows = true
Lighting.Ambient = Color3.fromRGB(9, 12, 15)
Lighting.OutdoorAmbient = Color3.fromRGB(5, 7, 10)
Lighting.FogColor = Color3.fromRGB(5, 7, 10)
Lighting.FogStart = 18
Lighting.FogEnd = 92
SoundService.AmbientReverb = Enum.ReverbType.StoneCorridor

local WorldFolder = workspace:WaitForChild("BunkerArchitecture")
local RuntimeFolder = Instance.new("Folder")
RuntimeFolder.Name = "Korpus4Runtime"
RuntimeFolder.Parent = workspace

-- Состояние матча
local currentDifficulty = Config.DEFAULT_DIFFICULTY
local matchRunning = true
local matchStartTime = os.clock()
local fusesInstalled = 0
local breakerPowered = false
local readingNoteCount = 0

local playerState: { [number]: {
	alive: boolean,
	escaped: boolean,
	fusesCarried: number,
	hidingLockerId: string?,
	savedCFrame: CFrame?,
	noiseRadius: number,
	noiseExpire: number,
	readingNote: boolean,
	flashlightOn: boolean,
} } = {}

local crateData: { [string]: {
	isOpen: boolean,
	hasBattery: boolean,
	batteryTaken: boolean,
	model: Model?,
	lidPart: BasePart?,
	batteryPart: BasePart?,
	prompt: ProximityPrompt?,
} } = {}

local doorOpenState: { [string]: boolean } = {}
local lockerOccupied: { [string]: number? } = {}
local lastNoisePoint: Vector3? = nil
local lastNoisePriority = "normal"

-- Хелпер для рассылки состояния HUD всем игрокам
local function broadcastState(statusMsg: string?)
	local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
	for _, plr in ipairs(Players:GetPlayers()) do
		local ps = playerState[plr.UserId]
		if ps then
			StateEvent:FireClient(plr, {
				difficulty = currentDifficulty,
				difficultyLabel = rules.label,
				fusesInstalled = fusesInstalled,
				fusesRequired = rules.requiredFuses,
				installDuration = rules.installDuration,
				fusesCarried = ps.fusesCarried,
				breakerPowered = breakerPowered,
				isHiding = ps.hidingLockerId ~= nil,
				hidingLockerId = ps.hidingLockerId,
				alive = ps.alive,
				escaped = ps.escaped,
				statusMessage = statusMsg,
				elapsedSec = math.floor(os.clock() - matchStartTime),
			})
		end
	end
end

local function updateBreakerVisuals()
	local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
	local breakerModel = WorldFolder:FindFirstChild("MainBreakerPanel")
	if not breakerModel then
		return
	end
	local prompt = breakerModel:FindFirstChild("BreakerPrompt", true) :: ProximityPrompt?
	if prompt then
		prompt.HoldDuration = rules.installDuration
		if breakerPowered then
			prompt.ActionText = "Щиток запитан"
			prompt.ObjectText = "Бегите к южному шлюзу!"
			prompt.Enabled = false
		else
			prompt.ActionText = string.format("Установить предохранитель (%d/%d)", fusesInstalled, rules.requiredFuses)
			prompt.ObjectText = string.format("Удерживайте %d сек.", rules.installDuration)
			prompt.Enabled = true
		end
	end

	for i = 1, 8 do
		local slot = breakerModel:FindFirstChild("FuseSlot_" .. i) :: BasePart?
		local led = breakerModel:FindFirstChild("FuseLed_" .. i) :: BasePart?
		local activeSlot = i <= rules.requiredFuses
		if slot then
			slot.Transparency = activeSlot and 0 or 1
		end
		if led then
			led.Transparency = activeSlot and 0 or 1
			if i <= fusesInstalled then
				led.Color = Color3.fromRGB(74, 222, 128)
			else
				led.Color = Color3.fromRGB(220, 38, 38)
			end
		end
	end

	local exitModel = WorldFolder:FindFirstChild("ExitBulkhead")
	if exitModel then
		local exitLed = exitModel:FindFirstChild("ExitBeacon") :: BasePart?
		local exitPrompt = exitModel:FindFirstChild("ExitPrompt", true) :: ProximityPrompt?
		if exitLed then
			exitLed.Color = breakerPowered and Color3.fromRGB(74, 222, 128) or Color3.fromRGB(220, 38, 38)
		end
		if exitPrompt then
			exitPrompt.ActionText = breakerPowered and "Открыть гермошлюз (Побег!)" or "Шлюз обесточен"
			exitPrompt.ObjectText = breakerPowered and "Покинуть КОРПУС-4" or string.format("Установите %d предохр. в щиток", rules.requiredFuses)
		end
	end
end

-- Спавн рандомных предохранителей на пьедесталах (4 на Обычном, 8 на Сложном)
local function spawnFuses()
	local old = RuntimeFolder:FindFirstChild("Fuses")
	if old then old:Destroy() end
	local folder = Instance.new("Folder")
	folder.Name = "Fuses"
	folder.Parent = RuntimeFolder

	local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
	local occupiedCells: { [string]: boolean } = {}

	for idx = 1, rules.requiredFuses do
		local pool = Config.FUSE_WING_POOLS[idx]
		if pool and #pool > 0 then
			local spot = pool[math.random(1, #pool)]
			occupiedCells[spot.gx .. "," .. spot.gz] = true
			local worldPos = Config.gridToWorld(spot.gx, spot.gz, 0)

			local model = Instance.new("Model")
			model.Name = "Fuse_" .. idx

			-- Стальная тумба на полу (никаких летающих объектов!)
			local ped = Instance.new("Part")
			ped.Name = "Pedestal"
			ped.Size = Vector3.new(2.2, 2.4, 2.2)
			ped.Position = worldPos + Vector3.new(0, 1.2, 0)
			ped.Anchored = true
			ped.Material = Enum.Material.Metal
			ped.Color = Color3.fromRGB(58, 66, 74)
			ped.Parent = model

			local fuse = Instance.new("Part")
			fuse.Name = "FuseCore"
			fuse.Shape = Enum.PartType.Cylinder
			fuse.Size = Vector3.new(1.5, 0.55, 0.55)
			fuse.CFrame = CFrame.new(worldPos + Vector3.new(0, 2.7, 0)) * CFrame.Angles(0, 0, math.rad(90))
			fuse.Anchored = true
			fuse.CanCollide = false
			fuse.Material = Enum.Material.Neon
			fuse.Color = Color3.fromRGB(235, 184, 72)
			fuse.Parent = model

			local light = Instance.new("PointLight")
			light.Color = Color3.fromRGB(245, 196, 81)
			light.Range = 10
			light.Brightness = 0.85
			light.Parent = fuse

			local prompt = Instance.new("ProximityPrompt")
			prompt.ActionText = "Взять силовой предохранитель"
			prompt.ObjectText = Config.getSectorName(spot.gx, spot.gz)
			prompt.KeyboardKeyCode = Enum.KeyCode.E
			prompt.MaxActivationDistance = 10
			prompt.RequiresLineOfSight = false
			prompt.Parent = fuse

			prompt.Triggered:Connect(function(plr)
				local ps = playerState[plr.UserId]
				if not ps or not ps.alive or ps.hidingLockerId then return end
				if not fuse.Parent then return end
				ps.fusesCarried += 1
				fuse:Destroy()
				broadcastState(string.format("%s подобрал предохранитель (+1)", plr.DisplayName))
			end)

			model.Parent = folder
		end
	end

	return occupiedCells
end

-- Инициализация 16 заземлённых ящиков снабжения с вероятностью ~50% на батарейку
local function setupCrates()
	local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
	table.clear(crateData)

	local cratesFolder = WorldFolder:FindFirstChild("SupplyCrates")
	if not cratesFolder then return end

	local ids = {}
	for _, m in ipairs(cratesFolder:GetChildren()) do
		if m:IsA("Model") then
			table.insert(ids, m.Name)
			local hasBat = math.random() < Config.BATTERY_CRATE_CHANCE
			crateData[m.Name] = {
				isOpen = false,
				hasBattery = hasBat,
				batteryTaken = false,
				model = m,
				lidPart = m:FindFirstChild("CrateLid") :: BasePart?,
				batteryPart = m:FindFirstChild("BatteryPack") :: BasePart?,
				prompt = m:FindFirstChild("CratePrompt", true) :: ProximityPrompt?,
			}
		end
	end

	-- Мягкий баланс числа батареек
	local count = 0
	for _, id in ipairs(ids) do
		if crateData[id].hasBattery then count += 1 end
	end
	while count < rules.minBatteryCrates and #ids > 0 do
		local pick = ids[math.random(1, #ids)]
		if not crateData[pick].hasBattery then
			crateData[pick].hasBattery = true
			count += 1
		end
	end
	while count > rules.maxBatteryCrates and #ids > 0 do
		local pick = ids[math.random(1, #ids)]
		if crateData[pick].hasBattery then
			crateData[pick].hasBattery = false
			count -= 1
		end
	end

	for id, cd in pairs(crateData) do
		if cd.lidPart then
			local closedCF = cd.lidPart:GetAttribute("ClosedCFrame")
			if typeof(closedCF) == "CFrame" then
				cd.lidPart.CFrame = closedCF
			else
				cd.lidPart:SetAttribute("ClosedCFrame", cd.lidPart.CFrame)
			end
		end
		if cd.batteryPart then
			cd.batteryPart.Transparency = 1
			cd.batteryPart.CanCollide = false
		end
		if cd.prompt then
			cd.prompt.ActionText = "Обыскать ящик"
			cd.prompt.ObjectText = "Ящик снабжения"
			cd.prompt.Enabled = true
			if not cd.prompt:GetAttribute("Hooked") then
				cd.prompt:SetAttribute("Hooked", true)
				cd.prompt.Triggered:Connect(function(plr)
					local ps = playerState[plr.UserId]
					local cur = crateData[id]
					if not ps or not ps.alive or ps.hidingLockerId or not cur then return end

					if not cur.isOpen then
						cur.isOpen = true
						if cur.lidPart then
							local baseCF = cur.lidPart:GetAttribute("ClosedCFrame") :: CFrame
							local openCF = baseCF * CFrame.new(0, 0.7, -0.75) * CFrame.Angles(math.rad(-105), 0, 0)
							TweenService:Create(cur.lidPart, TweenInfo.new(0.45, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { CFrame = openCF }):Play()
						end
						if cur.hasBattery then
							if cur.batteryPart then
								cur.batteryPart.Transparency = 0
							end
							if cur.prompt then
								cur.prompt.ActionText = "Взять батарейку из ящика"
								cur.prompt.ObjectText = "+45% заряда фонаря"
							end
							StateEvent:FireClient(plr, { statusMessage = "В ящике лежит батарейка «Элемент-373»!" })
						else
							if cur.prompt then
								cur.prompt.Enabled = false
							end
							StateEvent:FireClient(plr, { statusMessage = "Ящик пуст." })
						end
					elseif cur.hasBattery and not cur.batteryTaken then
						cur.batteryTaken = true
						if cur.batteryPart then
							cur.batteryPart.Transparency = 1
						end
						if cur.prompt then
							cur.prompt.Enabled = false
						end
						StateEvent:FireClient(plr, {
							batteryPickup = Config.BATTERY_RECHARGE,
							statusMessage = "Батарейка собрана (+45% или в запас)",
						})
					end
				end)
			end
		end
	end
end

-- Подключение шкафов укрытия (с настоящими 3D-прорезями), дверей, записок, щитка и шлюза
local function hookWorldInteractables()
	-- 1. Шкафы укрытия с 3D-прорезями
	local lockersFolder = WorldFolder:FindFirstChild("HideLockers")
	if lockersFolder then
		for _, m in ipairs(lockersFolder:GetChildren()) do
			local prompt = m:FindFirstChild("LockerPrompt", true) :: ProximityPrompt?
			local interior = m:FindFirstChild("InteriorAnchor") :: BasePart?
			local exitPart = m:FindFirstChild("ExitAnchor") :: BasePart?
			if prompt and interior and exitPart then
				prompt.Triggered:Connect(function(plr)
					local ps = playerState[plr.UserId]
					local char = plr.Character
					local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
					local hum = char and char:FindFirstChildOfClass("Humanoid")
					if not ps or not ps.alive or not hrp or not hum then return end

					if ps.hidingLockerId == m.Name then
						-- Выход из шкафа
						ps.hidingLockerId = nil
						lockerOccupied[m.Name] = nil
						hrp.Anchored = false
						hrp.CFrame = exitPart.CFrame
						hum.WalkSpeed = 11
						prompt.ActionText = "Спрятаться в шкафу"
						broadcastState(nil)
					elseif ps.hidingLockerId == nil and lockerOccupied[m.Name] == nil then
						-- Вход внутрь шкафа лицом наружу к 3D-прорезям!
						ps.hidingLockerId = m.Name
						ps.flashlightOn = false
						lockerOccupied[m.Name] = plr.UserId
						hum.WalkSpeed = 0
						hrp.Anchored = true
						hrp.CFrame = interior.CFrame
						prompt.ActionText = "Выйти из шкафа [E]"
						broadcastState(nil)
					end
				end)
			end
		end
	end

	-- 2. Гермодвери с тонким полотном и плавным открыванием
	local doorsFolder = WorldFolder:FindFirstChild("BunkerDoors")
	if doorsFolder then
		for _, m in ipairs(doorsFolder:GetChildren()) do
			local leaf = m:FindFirstChild("DoorLeaf") :: BasePart?
			local prompt = m:FindFirstChild("DoorPrompt", true) :: ProximityPrompt?
			if leaf and prompt then
				local closedCF = leaf.CFrame
				doorOpenState[m.Name] = false
				prompt.Triggered:Connect(function(plr)
					local ps = playerState[plr.UserId]
					if not ps or not ps.alive or ps.hidingLockerId then return end
					local isOpen = not doorOpenState[m.Name]
					doorOpenState[m.Name] = isOpen
					local targetCF = isOpen and (closedCF * CFrame.new(-4.8, 0, 4.6) * CFrame.Angles(0, math.rad(92), 0)) or closedCF
					TweenService:Create(leaf, TweenInfo.new(0.55, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { CFrame = targetCF }):Play()
					leaf.CanCollide = not isOpen
					prompt.ActionText = isOpen and "Закрыть дверь" or "Открыть дверь"
					lastNoisePoint = leaf.Position
					lastNoisePriority = "normal"
				end)
			end
		end
	end

	-- 3. Главный щиток (5 сек удержания на Обычном, 10 сек на Сложном!)
	local breaker = WorldFolder:FindFirstChild("MainBreakerPanel")
	if breaker then
		local prompt = breaker:FindFirstChild("BreakerPrompt", true) :: ProximityPrompt?
		if prompt then
			prompt.Triggered:Connect(function(plr)
				local ps = playerState[plr.UserId]
				local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
				if not ps or not ps.alive or ps.hidingLockerId or breakerPowered then return end
				if ps.fusesCarried <= 0 then
					StateEvent:FireClient(plr, { statusMessage = "Нет предохранителя — найдите их в крыльях бункера!" })
					return
				end
				ps.fusesCarried -= 1
				fusesInstalled = math.min(rules.requiredFuses, fusesInstalled + 1)
				lastNoisePoint = prompt.Parent and (prompt.Parent :: BasePart).Position or Vector3.zero

				if fusesInstalled >= rules.requiredFuses then
					breakerPowered = true
					lastNoisePriority = "alarm"
					updateBreakerVisuals()
					broadcastState("СИРЕНА! Все предохранители установлены — бегите к южному шлюзу!")
				else
					lastNoisePriority = "normal"
					updateBreakerVisuals()
					broadcastState(string.format("%s установил предохранитель (%d/%d)", plr.DisplayName, fusesInstalled, rules.requiredFuses))
				end
			end)
		end
	end

	-- 4. Южный выходной шлюз
	local exitBulkhead = WorldFolder:FindFirstChild("ExitBulkhead")
	if exitBulkhead then
		local prompt = exitBulkhead:FindFirstChild("ExitPrompt", true) :: ProximityPrompt?
		if prompt then
			prompt.Triggered:Connect(function(plr)
				local ps = playerState[plr.UserId]
				if not ps or not ps.alive then return end
				if not breakerPowered then
					local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal
					StateEvent:FireClient(plr, { statusMessage = string.format("Шлюз обесточен! Установите %d предохр. в щиток.", rules.requiredFuses) })
					return
				end
				ps.escaped = true
				broadcastState(string.format("%s прорвался через южный гермошлюз и выжил!", plr.DisplayName))
				StateEvent:FireClient(plr, { matchOutcome = "escaped" })
			end)
		end
	end

	-- 5. Шесть журналов смены с лором
	local notesFolder = WorldFolder:FindFirstChild("FieldNotes")
	if notesFolder then
		for _, m in ipairs(notesFolder:GetChildren()) do
			local prompt = m:FindFirstChild("NotePrompt", true) :: ProximityPrompt?
			local noteIdx = m:GetAttribute("NoteIndex") :: number?
			if prompt and noteIdx and Config.NOTES[noteIdx] then
				prompt.Triggered:Connect(function(plr)
					local ps = playerState[plr.UserId]
					if not ps or not ps.alive or ps.hidingLockerId then return end
					ps.readingNote = true
					readingNoteCount += 1
					NoteEvent:FireClient(plr, Config.NOTES[noteIdx])
				end)
			end
		end
	end
end

-- Постройка ужасающей 3D-модели монстра (вывернутые конечности, кривые острые зубы, 4-лапое ползание)
local function buildStalkerModel(): (Model, BasePart, { BasePart })
	local old = RuntimeFolder:FindFirstChild("StalkerMonster")
	if old then old:Destroy() end

	local model = Instance.new("Model")
	model.Name = "StalkerMonster"

	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = Vector3.new(2.2, 2.2, 2.2)
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CFrame = CFrame.new(Config.gridToWorld(Config.STALKER_SPAWN.gx, Config.STALKER_SPAWN.gz, 4.5))
	root.Parent = model

	local fleshColor = Color3.fromRGB(36, 30, 32)
	local boneColor = Color3.fromRGB(196, 184, 166)

	local torso = Instance.new("Part")
	torso.Name = "Torso"
	torso.Size = Vector3.new(1.8, 3.2, 1.2)
	torso.Anchored = true
	torso.CanCollide = false
	torso.Material = Enum.Material.Slate
	torso.Color = fleshColor
	torso.Parent = model

	local skull = Instance.new("Part")
	skull.Name = "Skull"
	skull.Shape = Enum.PartType.Ball
	skull.Size = Vector3.new(1.9, 2.1, 2.0)
	skull.Anchored = true
	skull.CanCollide = false
	skull.Material = Enum.Material.SmoothPlastic
	skull.Color = Color3.fromRGB(168, 158, 146)
	skull.Parent = model

	-- Кривая разверстая челюсть и острые зубы
	local jaw = Instance.new("Part")
	jaw.Name = "LowerJaw"
	jaw.Size = Vector3.new(1.5, 0.75, 1.4)
	jaw.Anchored = true
	jaw.CanCollide = false
	jaw.Material = Enum.Material.Slate
	jaw.Color = Color3.fromRGB(92, 16, 20)
	jaw.Parent = model

	local teeth: { BasePart } = {}
	for t = 1, 8 do
		local tooth = Instance.new("Part")
		tooth.Name = "Tooth_" .. t
		tooth.Size = Vector3.new(0.14, 0.42, 0.14)
		tooth.Anchored = true
		tooth.CanCollide = false
		tooth.Material = Enum.Material.SmoothPlastic
		tooth.Color = boneColor
		tooth.Parent = model
		table.insert(teeth, tooth)
	end

	local eyeL = Instance.new("Part")
	eyeL.Name = "EyeL"
	eyeL.Shape = Enum.PartType.Ball
	eyeL.Size = Vector3.new(0.28, 0.28, 0.28)
	eyeL.Anchored = true
	eyeL.CanCollide = false
	eyeL.Material = Enum.Material.Neon
	eyeL.Color = Color3.fromRGB(235, 36, 36)
	eyeL.Parent = model

	local eyeR = eyeL:Clone()
	eyeR.Name = "EyeR"
	eyeR.Parent = model

	local limbs: { BasePart } = {}
	for i = 1, 4 do
		local limb = Instance.new("Part")
		limb.Name = "Limb_" .. i
		limb.Size = Vector3.new(0.38, 4.6, 0.38)
		limb.Anchored = true
		limb.CanCollide = false
		limb.Material = Enum.Material.Slate
		limb.Color = fleshColor
		limb.Parent = model
		table.insert(limbs, limb)
	end

	model.PrimaryPart = root
	model.Parent = RuntimeFolder
	return model, root, limbs
end

local stalkerModel, stalkerRoot, stalkerLimbs = buildStalkerModel()
local stalkerPos = Config.gridToWorld(Config.STALKER_SPAWN.gx, Config.STALKER_SPAWN.gz, 4.5)
local stalkerYaw = 0
local stalkerStance = "bipedal" -- "bipedal" | "crawl_floor" | "crawl_ceiling"
local stanceTimer = 8.0
local patrolIndex = 1
local gaitPhase = 0
local proximityCooldown: { [number]: number } = {}

-- BFS поиск пути по сетке 27x23
local function findNextWaypoint(fromPos: Vector3, toPos: Vector3): Vector3
	local sx, sz = Config.worldToGrid(fromPos)
	local tx, tz = Config.worldToGrid(toPos)
	if sx == tx and sz == tz then
		return toPos
	end

	local startKey = sx .. "," .. sz
	local goalKey = tx .. "," .. tz
	local queue = { { gx = sx, gz = sz } }
	local head = 1
	local parent: { [string]: { gx: number, gz: number }? } = {}
	local visited: { [string]: boolean } = { [startKey] = true }

	local dirs = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
	local found = false

	while head <= #queue and head < 700 do
		local cur = queue[head]
		head += 1
		if cur.gx == tx and cur.gz == tz then
			found = true
			break
		end
		for _, d in ipairs(dirs) do
			local nx, nz = cur.gx + d[1], cur.gz + d[2]
			local k = nx .. "," .. nz
			if not visited[k] and Config.getTile(nx, nz) ~= "#" then
				visited[k] = true
				parent[k] = cur
				table.insert(queue, { gx = nx, gz = nz })
			end
		end
	end

	if not found then
		return toPos
	end

	local step = { gx = tx, gz = tz }
	local guard = 0
	while guard < 120 do
		guard += 1
		local p = parent[step.gx .. "," .. step.gz]
		if not p or (p.gx == sx and p.gz == sz) then
			break
		end
		step = p
	end
	return Config.gridToWorld(step.gx, step.gz, 4.5)
end

-- Сброс нового забега с выбранной сложностью
local function startNewMatch(diff: string)
	if diff == "nightmare" or diff == "normal" then
		currentDifficulty = diff
	end
	fusesInstalled = 0
	breakerPowered = false
	matchStartTime = os.clock()
	matchRunning = true
	lastNoisePoint = nil
	table.clear(lockerOccupied)

	stalkerPos = Config.gridToWorld(Config.STALKER_SPAWN.gx, Config.STALKER_SPAWN.gz, 4.5)
	stalkerStance = "bipedal"
	patrolIndex = 1

	spawnFuses()
	setupCrates()
	updateBreakerVisuals()

	local spawnPos = Config.gridToWorld(Config.PLAYER_SPAWN.gx, Config.PLAYER_SPAWN.gz, 4.0)
	for _, plr in ipairs(Players:GetPlayers()) do
		playerState[plr.UserId] = {
			alive = true,
			escaped = false,
			fusesCarried = 0,
			hidingLockerId = nil,
			savedCFrame = nil,
			noiseRadius = 0,
			noiseExpire = 0,
			readingNote = false,
			flashlightOn = true,
		}
		local char = plr.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if hrp then
			hrp.Anchored = false
			hrp.CFrame = CFrame.new(spawnPos + Vector3.new(math.random(-2, 2), 0, math.random(-2, 2)))
		end
		if hum then
			hum.WalkSpeed = 11
		end
	end

	local rules = Config.DIFFICULTY_RULES[currentDifficulty]
	broadcastState(string.format("Смена начата (%s): найдите %d предохр. и обыскивайте ящики!", rules.label, rules.requiredFuses))
end

-- Обработка событий от клиента (шум, смена сложности, закрытие записки)
ActionEvent.OnServerEvent:Connect(function(plr, payload)
	if type(payload) ~= "table" then return end
	local ps = playerState[plr.UserId]
	if not ps then return end

	if payload.kind == "noise" and type(payload.radius) == "number" then
		local char = plr.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if hrp and payload.radius >= 28 then
			lastNoisePoint = hrp.Position
			lastNoisePriority = payload.radius >= 55 and "alarm" or "normal"
		end
	elseif payload.kind == "close_note" then
		if ps.readingNote then
			ps.readingNote = false
			readingNoteCount = math.max(0, readingNoteCount - 1)
		end
	elseif payload.kind == "set_difficulty" and (payload.difficulty == "normal" or payload.difficulty == "nightmare") then
		startNewMatch(payload.difficulty)
	elseif payload.kind == "restart" then
		startNewMatch(currentDifficulty)
	end
end)

Players.PlayerAdded:Connect(function(plr)
	playerState[plr.UserId] = {
		alive = true,
		escaped = false,
		fusesCarried = 0,
		hidingLockerId = nil,
		savedCFrame = nil,
		noiseRadius = 0,
		noiseExpire = 0,
		readingNote = false,
		flashlightOn = true,
	}
	plr.CharacterAdded:Connect(function(char)
		task.wait(0.2)
		local hrp = char:WaitForChild("HumanoidRootPart", 5) :: BasePart?
		local hum = char:WaitForChild("Humanoid", 5) :: Humanoid?
		if hrp then
			hrp.CFrame = CFrame.new(Config.gridToWorld(Config.PLAYER_SPAWN.gx, Config.PLAYER_SPAWN.gz, 4.0))
		end
		if hum then
			hum.WalkSpeed = 11
			hum.JumpPower = 0
		end
		broadcastState(nil)
	end)
end)

Players.PlayerRemoving:Connect(function(plr)
	local ps = playerState[plr.UserId]
	if ps and ps.hidingLockerId then
		lockerOccupied[ps.hidingLockerId] = nil
	end
	playerState[plr.UserId] = nil
end)

-- Основной цикл ИИ монстра (хромая походка, ползание на четвереньках и по потолку, тишина при сближении)
RunService.Heartbeat:Connect(function(dt)
	if not matchRunning then return end
	local activePlayers = Players:GetPlayers()
	if #activePlayers == 0 then return end

	-- В одиночной игре при чтении журнала монстр замирает, чтобы игрок мог спокойно читать лор!
	if #activePlayers == 1 and readingNoteCount > 0 then
		return
	end

	local rules = Config.DIFFICULTY_RULES[currentDifficulty] or Config.DIFFICULTY_RULES.normal

	-- Находим ближайшего незамаскированного живого игрока
	local huntTarget: Player? = nil
	local huntPos: Vector3? = nil
	local bestDist = 9999

	for _, plr in ipairs(activePlayers) do
		local ps = playerState[plr.UserId]
		local char = plr.Character
		local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if ps and ps.alive and not ps.escaped and hrp then
			local d = (hrp.Position - stalkerPos).Magnitude
			-- Сообщаем клиенту дистанцию для тишины напряжения и лёгкой тряски камеры
			if d < 46 then
				local now = os.clock()
				if not proximityCooldown[plr.UserId] or now - proximityCooldown[plr.UserId] > 18 then
					proximityCooldown[plr.UserId] = now
					StateEvent:FireClient(plr, { proximityCue = true, stalkerDist = d })
				end
			end

			if not ps.hidingLockerId and d < 42 and d < bestDist then
				bestDist = d
				huntTarget = plr
				huntPos = hrp.Position
			end
		end
	end

	local goalPos: Vector3
	local speed = rules.stalkerSpeed
	if huntPos then
		goalPos = huntPos
		speed = rules.stalkerHuntSpeed
	elseif lastNoisePoint then
		goalPos = lastNoisePoint
		speed = rules.stalkerSpeed * 1.15
		if (stalkerPos - lastNoisePoint).Magnitude < 6 then
			lastNoisePoint = nil
		end
	else
		local wp = Config.PATROL_WAYPOINTS[patrolIndex]
		goalPos = Config.gridToWorld(wp.gx, wp.gz, 4.5)
		if (Vector3.new(stalkerPos.X, 0, stalkerPos.Z) - Vector3.new(goalPos.X, 0, goalPos.Z)).Magnitude < 5 then
			patrolIndex = (patrolIndex % #Config.PATROL_WAYPOINTS) + 1
		end
	end

	-- Переключение стоек (хромая двуногая / ползком на четвереньках / ползком по потолку!)
	stanceTimer -= dt
	if stanceTimer <= 0 then
		stanceTimer = 6 + math.random() * 6
		local r = math.random()
		if r < 0.42 then
			stalkerStance = "crawl_floor"
		elseif r < 0.72 then
			stalkerStance = "crawl_ceiling"
		else
			stalkerStance = "bipedal"
		end
	end

	local nextStep = findNextWaypoint(stalkerPos, goalPos)
	local flatDelta = Vector3.new(nextStep.X - stalkerPos.X, 0, nextStep.Z - stalkerPos.Z)
	if flatDelta.Magnitude > 0.2 then
		local dir = flatDelta.Unit
		stalkerPos += dir * math.min(flatDelta.Magnitude, speed * dt)
		stalkerYaw = math.atan2(-dir.X, -dir.Z)
	end

	gaitPhase += dt * (huntPos and 9.5 or 6.2)
	local limpRoll = math.sin(gaitPhase) * 0.26 + 0.14 -- выраженная косая хромота
	local bodyY = 4.6 + math.abs(math.sin(gaitPhase)) * 0.45
	local bodyPitch = 0.22
	if stalkerStance == "crawl_floor" then
		bodyY = 2.1
		bodyPitch = math.rad(-72)
	elseif stalkerStance == "crawl_ceiling" then
		bodyY = Config.WALL_HEIGHT - 1.65
		bodyPitch = math.rad(108)
	end

	local rootCF = CFrame.new(stalkerPos.X, bodyY, stalkerPos.Z) * CFrame.Angles(0, stalkerYaw, limpRoll) * CFrame.Angles(bodyPitch, 0, 0)
	stalkerRoot.CFrame = rootCF

	-- Анимация частей тела монстра
	local torso = stalkerModel:FindFirstChild("Torso") :: BasePart?
	local skull = stalkerModel:FindFirstChild("Skull") :: BasePart?
	local jaw = stalkerModel:FindFirstChild("LowerJaw") :: BasePart?
	local eyeL = stalkerModel:FindFirstChild("EyeL") :: BasePart?
	local eyeR = stalkerModel:FindFirstChild("EyeR") :: BasePart?

	if torso then torso.CFrame = rootCF end
	if skull then skull.CFrame = rootCF * CFrame.new(0, 2.35, -0.35) * CFrame.Angles(0.18, math.sin(gaitPhase * 0.7) * 0.18, 0.22) end
	if jaw and skull then
		local jawOpen = 0.25 + math.abs(math.sin(gaitPhase * 1.4)) * 0.35
		jaw.CFrame = skull.CFrame * CFrame.new(0, -0.82 - jawOpen * 0.35, -0.45) * CFrame.Angles(-jawOpen, 0, 0.08)
	end
	if eyeL and skull then eyeL.CFrame = skull.CFrame * CFrame.new(-0.42, 0.22, -0.85) end
	if eyeR and skull then eyeR.CFrame = skull.CFrame * CFrame.new(0.42, 0.26, -0.85) end

	for idx, limb in ipairs(stalkerLimbs) do
		local side = (idx % 2 == 1) and -1.35 or 1.35
		local isFront = idx <= 2
		local swing = math.sin(gaitPhase + idx * 1.6) * 0.65
		local yOff = isFront and 0.6 or -1.4
		limb.CFrame = rootCF * CFrame.new(side, yOff, -0.25) * CFrame.Angles(swing, 0, side * 0.18)
	end

	-- Захват игрока -> запуск длинного 3.6-сек скримера с прыжком на лицо!
	if huntTarget and bestDist < 5.2 then
		local ps = playerState[huntTarget.UserId]
		if ps and ps.alive and not ps.hidingLockerId then
			ps.alive = false
			JumpscareEvent:FireClient(huntTarget, { duration = Config.JUMPSCARE_DURATION })
			broadcastState(string.format("%s погиб в темноте КОРПУСА-4...", huntTarget.DisplayName))
		end
	end
end)

-- Запуск мира
hookWorldInteractables()
startNewMatch(Config.DEFAULT_DIFFICULTY)
`;
}

/**
 * Generates StarterPlayer.StarterPlayerScripts.Korpus4Client (LocalScript).
 * Handles First-Person camera, Soviet flashlight + dynamo crank, 27x23 Tactical Map,
 * Russian HUD with 4/8 fuse pips, Lore Note reader, Shader & Volume settings,
 * tension silence + camera shake, and the 3.6s leap-to-face jumpscare with blood drops!
 */
export function buildClientScriptLuau(): string {
  return `-- StarterPlayer.StarterPlayerScripts.Korpus4Client
-- Клиентский скрипт «КОРПУС-4»: вид от 1-го лица, фонарь, HUD, схема 27x23, шейдеры, скример

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Lighting = game:GetService("Lighting")

local LocalPlayer = Players.LocalPlayer
local Camera = workspace.CurrentCamera
local Config = require(ReplicatedStorage:WaitForChild("BunkerConfig"))
local Remotes = ReplicatedStorage:WaitForChild("Korpus4Remotes")

local StateEvent = Remotes:WaitForChild("GameStateEvent") :: RemoteEvent
local ActionEvent = Remotes:WaitForChild("PlayerActionEvent") :: RemoteEvent
local JumpscareEvent = Remotes:WaitForChild("JumpscareEvent") :: RemoteEvent
local NoteEvent = Remotes:WaitForChild("NoteEvent") :: RemoteEvent

-- Фиксируем вид строго от 1-го лица
LocalPlayer.CameraMode = Enum.CameraMode.LockFirstPerson
LocalPlayer.CameraMinZoomDistance = 0.5
LocalPlayer.CameraMaxZoomDistance = 0.5

-- Состояние клиента
local flashlightOn = true
local battery = 100
local spareBatteries = 0
local stamina = 100
local isCrouching = false
local isSprinting = false
local isCranking = false
local isHiding = false
local jumpscareActive = false
local jumpscareTimer = 0
local lastDifficulty = Config.DEFAULT_DIFFICULTY
local fusesInstalled = 0
local fusesRequired = 4
local fusesCarried = 0
local breakerPowered = false
local settings = {
	brightness = 0.0,
	contrast = 0.12,
	masterVol = 0.85,
	ambientVol = 0.65,
	monsterVol = 0.95,
}

-- Цветокоррекция (шейдер затемнения/осветления в настройках)
local colorCorr = Lighting:FindFirstChildOfClass("ColorCorrectionEffect")
if not colorCorr then
	colorCorr = Instance.new("ColorCorrectionEffect")
	colorCorr.Parent = Lighting
end

-- Звуковые каналы (эмбиент, приближение твари, низкий долгий скример)
local function makeSound(name: string, id: string, vol: number, looped: boolean, speed: number): Sound
	local s = Instance.new("Sound")
	s.Name = name
	s.SoundId = id
	s.Volume = vol
	s.Looped = looped
	s.PlaybackSpeed = speed
	s.Parent = workspace
	return s
end

local ambientSound = makeSound("KorpusAmbient", Config.AUDIO.ambientId, 0.45, true, 0.85)
local proxSound = makeSound("KorpusProximity", Config.AUDIO.proximityId, 0.85, false, 0.95)
local screamerMain = makeSound("KorpusScreamerMain", Config.AUDIO.screamerId, 1.0, false, Config.AUDIO.screamerPlaybackSpeed)
local screamerSub = makeSound("KorpusScreamerSub", Config.AUDIO.screamerId, 0.85, false, Config.AUDIO.screamerSubPlaybackSpeed)
if Config.AUDIO.ambientId ~= "" then
	ambientSound:Play()
end

-- Ручной фонарик (крепится к голове игрока и светит вперёд по направлению камеры)
local spotLight: SpotLight? = nil
local function attachFlashlight(char: Model)
	local head = char:WaitForChild("Head", 5) :: BasePart?
	if not head then return end
	local old = head:FindFirstChild("KorpusFlashlight")
	if old then old:Destroy() end
	local light = Instance.new("SpotLight")
	light.Name = "KorpusFlashlight"
	light.Face = Enum.NormalId.Front
	light.Angle = 56
	light.Range = 54
	light.Brightness = 3.2
	light.Color = Color3.fromRGB(255, 236, 198)
	light.Shadows = true
	light.Parent = head
	spotLight = light
end

if LocalPlayer.Character then attachFlashlight(LocalPlayer.Character) end
LocalPlayer.CharacterAdded:Connect(attachFlashlight)

-- Построение минималистичного индустриального HUD (ScreenGui)
local gui = Instance.new("ScreenGui")
gui.Name = "Korpus4HUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.Parent = LocalPlayer:WaitForChild("PlayerGui")

-- Верхняя левая панель сектора и предохранителей
local topCard = Instance.new("Frame")
topCard.Size = UDim2.new(0, 340, 0, 96)
topCard.Position = UDim2.new(0, 20, 0, 20)
topCard.BackgroundColor3 = Color3.fromRGB(10, 13, 16)
topCard.BackgroundTransparency = 0.14
topCard.BorderColor3 = Color3.fromRGB(70, 74, 78)
topCard.Parent = gui

local sectorLabel = Instance.new("TextLabel")
sectorLabel.Size = UDim2.new(1, -20, 0, 22)
sectorLabel.Position = UDim2.new(0, 12, 0, 8)
sectorLabel.BackgroundTransparency = 1
sectorLabel.Font = Enum.Font.Oswald
sectorLabel.TextSize = 18
sectorLabel.TextColor3 = Color3.fromRGB(212, 164, 62)
sectorLabel.TextXAlignment = Enum.TextXAlignment.Left
sectorLabel.Text = "ДИСПЕТЧЕРСКАЯ"
sectorLabel.Parent = topCard

local objLabel = Instance.new("TextLabel")
objLabel.Size = UDim2.new(1, -20, 0, 32)
objLabel.Position = UDim2.new(0, 12, 0, 32)
objLabel.BackgroundTransparency = 1
objLabel.Font = Enum.Font.Gotham
objLabel.TextSize = 13
objLabel.TextWrapped = true
objLabel.TextColor3 = Color3.fromRGB(229, 226, 220)
objLabel.TextXAlignment = Enum.TextXAlignment.Left
objLabel.Text = "Найдите предохранители и обыскивайте ящики с батарейками"
objLabel.Parent = topCard

local fuseStatus = Instance.new("TextLabel")
fuseStatus.Size = UDim2.new(1, -20, 0, 20)
fuseStatus.Position = UDim2.new(0, 12, 0, 68)
fuseStatus.BackgroundTransparency = 1
fuseStatus.Font = Enum.Font.Code
fuseStatus.TextSize = 13
fuseStatus.TextColor3 = Color3.fromRGB(190, 186, 178)
fuseStatus.TextXAlignment = Enum.TextXAlignment.Left
fuseStatus.Text = "Щиток 0/4 · Обычный (5 сек)"
fuseStatus.Parent = topCard

-- Верхняя центральная строка уведомлений
local statusBanner = Instance.new("TextLabel")
statusBanner.Size = UDim2.new(0, 520, 0, 34)
statusBanner.Position = UDim2.new(0.5, -260, 0, 20)
statusBanner.BackgroundColor3 = Color3.fromRGB(11, 14, 17)
statusBanner.BackgroundTransparency = 0.1
statusBanner.BorderColor3 = Color3.fromRGB(212, 164, 62)
statusBanner.Font = Enum.Font.GothamMedium
statusBanner.TextSize = 14
statusBanner.TextColor3 = Color3.fromRGB(244, 239, 228)
statusBanner.Visible = false
statusBanner.Parent = gui

local function showBanner(msg: string)
	statusBanner.Text = msg
	statusBanner.Visible = true
	task.delay(4.5, function()
		if statusBanner.Text == msg then
			statusBanner.Visible = false
		end
	end)
end

-- Нижняя левая панель (Фонарь, Силы, Подсказки)
local bottomCard = Instance.new("Frame")
bottomCard.Size = UDim2.new(0, 260, 0, 96)
bottomCard.Position = UDim2.new(0, 20, 1, -116)
bottomCard.BackgroundColor3 = Color3.fromRGB(10, 13, 16)
bottomCard.BackgroundTransparency = 0.14
bottomCard.BorderColor3 = Color3.fromRGB(70, 74, 78)
bottomCard.Parent = gui

local batText = Instance.new("TextLabel")
batText.Size = UDim2.new(1, -20, 0, 18)
batText.Position = UDim2.new(0, 10, 0, 8)
batText.BackgroundTransparency = 1
batText.Font = Enum.Font.Code
batText.TextSize = 12
batText.TextColor3 = Color3.fromRGB(212, 164, 62)
batText.TextXAlignment = Enum.TextXAlignment.Left
batText.Text = "ФОНАРЬ [F] · 100%"
batText.Parent = bottomCard

local batBarBg = Instance.new("Frame")
batBarBg.Size = UDim2.new(1, -20, 0, 6)
batBarBg.Position = UDim2.new(0, 10, 0, 28)
batBarBg.BackgroundColor3 = Color3.fromRGB(28, 33, 38)
batBarBg.BorderSizePixel = 0
batBarBg.Parent = bottomCard

local batFill = Instance.new("Frame")
batFill.Size = UDim2.new(1, 0, 1, 0)
batFill.BackgroundColor3 = Color3.fromRGB(212, 164, 62)
batFill.BorderSizePixel = 0
batFill.Parent = batBarBg

local stamText = Instance.new("TextLabel")
stamText.Size = UDim2.new(1, -20, 0, 18)
stamText.Position = UDim2.new(0, 10, 0, 42)
stamText.BackgroundTransparency = 1
stamText.Font = Enum.Font.Code
stamText.TextSize = 12
stamText.TextColor3 = Color3.fromRGB(143, 169, 152)
stamText.TextXAlignment = Enum.TextXAlignment.Left
stamText.Text = "СИЛЫ [SHIFT] · 100%"
stamText.Parent = bottomCard

local stamBarBg = Instance.new("Frame")
stamBarBg.Size = UDim2.new(1, -20, 0, 6)
stamBarBg.Position = UDim2.new(0, 10, 0, 62)
stamBarBg.BackgroundColor3 = Color3.fromRGB(28, 33, 38)
stamBarBg.BorderSizePixel = 0
stamBarBg.Parent = bottomCard

local stamFill = Instance.new("Frame")
stamFill.Size = UDim2.new(1, 0, 1, 0)
stamFill.BackgroundColor3 = Color3.fromRGB(143, 169, 152)
stamFill.BorderSizePixel = 0
stamFill.Parent = stamBarBg

local keysHint = Instance.new("TextLabel")
keysHint.Size = UDim2.new(1, -20, 0, 16)
keysHint.Position = UDim2.new(0, 10, 0, 74)
keysHint.BackgroundTransparency = 1
keysHint.Font = Enum.Font.Code
keysHint.TextSize = 11
keysHint.TextColor3 = Color3.fromRGB(154, 150, 142)
keysHint.TextXAlignment = Enum.TextXAlignment.Left
keysHint.Text = "R Динамо · C Присед · M Схема · O Настр."
keysHint.Parent = bottomCard

-- Плашка шкафа с прорезями
local hidingBanner = Instance.new("TextLabel")
hidingBanner.Size = UDim2.new(0, 320, 0, 28)
hidingBanner.Position = UDim2.new(0.5, -160, 1, -76)
hidingBanner.BackgroundColor3 = Color3.fromRGB(10, 13, 16)
hidingBanner.BackgroundTransparency = 0.15
hidingBanner.BorderColor3 = Color3.fromRGB(143, 169, 152)
hidingBanner.Font = Enum.Font.Code
hidingBanner.TextSize = 13
hidingBanner.TextColor3 = Color3.fromRGB(168, 196, 178)
hidingBanner.Text = "ВЫ В ШКАФУ · ПРОРЕЗИ · [E] ВЫЙТИ"
hidingBanner.Visible = false
hidingBanner.Parent = gui

-- Красный оверлей скримера с каплями крови (центр остаётся открытым, чтобы было видно лицо твари!)
local bloodOverlay = Instance.new("Frame")
bloodOverlay.Size = UDim2.new(1, 0, 1, 0)
bloodOverlay.BackgroundColor3 = Color3.fromRGB(130, 8, 12)
bloodOverlay.BackgroundTransparency = 1
bloodOverlay.BorderSizePixel = 0
bloodOverlay.Parent = gui

for i = 1, 12 do
	local drop = Instance.new("Frame")
	local edgeX = (i <= 6) and (math.random(2, 22) / 100) or (math.random(76, 94) / 100)
	local edgeY = math.random(5, 88) / 100
	drop.Size = UDim2.new(0, math.random(18, 46), 0, math.random(24, 62))
	drop.Position = UDim2.new(edgeX, 0, edgeY, 0)
	drop.BackgroundColor3 = Color3.fromRGB(145, 10, 14)
	drop.BackgroundTransparency = 1
	drop.BorderSizePixel = 0
	drop.Name = "BloodDrop"
	drop.Parent = bloodOverlay
end

-- Окно чтения записок (стилизованная состаренная бумага + крупный шрифт)
local noteModal = Instance.new("Frame")
noteModal.Size = UDim2.new(0, 620, 0, 460)
noteModal.Position = UDim2.new(0.5, -310, 0.5, -230)
noteModal.BackgroundColor3 = Color3.fromRGB(224, 212, 184)
noteModal.BorderColor3 = Color3.fromRGB(92, 74, 52)
noteModal.BorderSizePixel = 3
noteModal.Visible = false
noteModal.Parent = gui

local noteTitle = Instance.new("TextLabel")
noteTitle.Size = UDim2.new(1, -40, 0, 36)
noteTitle.Position = UDim2.new(0, 20, 0, 16)
noteTitle.BackgroundTransparency = 1
noteTitle.Font = Enum.Font.Oswald
noteTitle.TextSize = 24
noteTitle.TextColor3 = Color3.fromRGB(36, 26, 18)
noteTitle.TextXAlignment = Enum.TextXAlignment.Left
noteTitle.Parent = noteModal

local noteBody = Instance.new("TextLabel")
noteBody.Size = UDim2.new(1, -40, 1, -110)
noteBody.Position = UDim2.new(0, 20, 0, 58)
noteBody.BackgroundTransparency = 1
noteBody.Font = Enum.Font.Serif
noteBody.TextSize = 18
noteBody.TextWrapped = true
noteBody.TextColor3 = Color3.fromRGB(44, 34, 24)
noteBody.TextXAlignment = Enum.TextXAlignment.Left
noteBody.TextYAlignment = Enum.TextYAlignment.Top
noteBody.Parent = noteModal

local noteCloseBtn = Instance.new("TextButton")
noteCloseBtn.Size = UDim2.new(0, 180, 0, 36)
noteCloseBtn.Position = UDim2.new(1, -200, 1, -48)
noteCloseBtn.BackgroundColor3 = Color3.fromRGB(58, 42, 28)
noteCloseBtn.Font = Enum.Font.GothamBold
noteCloseBtn.TextSize = 14
noteCloseBtn.TextColor3 = Color3.fromRGB(242, 234, 214)
noteCloseBtn.Text = "Закрыть журнал"
noteCloseBtn.Parent = noteModal

noteCloseBtn.MouseButton1Click:Connect(function()
	noteModal.Visible = false
	ActionEvent:FireServer({ kind = "close_note" })
end)

-- Компактное меню настроек (яркость/шейдер, громкость, сложность Обычный/Сложный)
local settingsModal = Instance.new("Frame")
settingsModal.Size = UDim2.new(0, 420, 0, 270)
settingsModal.Position = UDim2.new(0.5, -210, 0.5, -135)
settingsModal.BackgroundColor3 = Color3.fromRGB(11, 14, 17)
settingsModal.BorderColor3 = Color3.fromRGB(212, 164, 62)
settingsModal.Visible = false
settingsModal.Parent = gui

local setTitle = Instance.new("TextLabel")
setTitle.Size = UDim2.new(1, -24, 0, 30)
setTitle.Position = UDim2.new(0, 14, 0, 10)
setTitle.BackgroundTransparency = 1
setTitle.Font = Enum.Font.Oswald
setTitle.TextSize = 20
setTitle.TextColor3 = Color3.fromRGB(244, 241, 234)
setTitle.TextXAlignment = Enum.TextXAlignment.Left
setTitle.Text = "НАСТРОЙКИ И РЕЖИМ СЛОЖНОСТИ [O]"
setTitle.Parent = settingsModal

local function makeBtn(text: string, x: number, y: number, w: number, bg: Color3, cb: () -> ())
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(0, w, 0, 34)
	b.Position = UDim2.new(0, x, 0, y)
	b.BackgroundColor3 = bg
	b.BorderColor3 = Color3.fromRGB(120, 120, 118)
	b.Font = Enum.Font.GothamMedium
	b.TextSize = 13
	b.TextColor3 = Color3.fromRGB(244, 241, 234)
	b.Text = text
	b.Parent = settingsModal
	b.MouseButton1Click:Connect(cb)
	return b
end

makeBtn("Темнее (-)", 14, 54, 185, Color3.fromRGB(24, 29, 34), function()
	settings.brightness = math.clamp(settings.brightness - 0.08, -0.35, 0.45)
	colorCorr.Brightness = settings.brightness
end)
makeBtn("Светлее (+)", 216, 54, 190, Color3.fromRGB(24, 29, 34), function()
	settings.brightness = math.clamp(settings.brightness + 0.08, -0.35, 0.45)
	colorCorr.Brightness = settings.brightness
end)
makeBtn("Обычный (4 пред. / 5с)", 14, 108, 185, Color3.fromRGB(36, 46, 54), function()
	ActionEvent:FireServer({ kind = "set_difficulty", difficulty = "normal" })
	settingsModal.Visible = false
end)
makeBtn("Сложный (8 пред. / 10с)", 216, 108, 190, Color3.fromRGB(127, 29, 29), function()
	ActionEvent:FireServer({ kind = "set_difficulty", difficulty = "nightmare" })
	settingsModal.Visible = false
end)
makeBtn("Начать смену заново", 14, 162, 392, Color3.fromRGB(48, 28, 28), function()
	ActionEvent:FireServer({ kind = "restart" })
	settingsModal.Visible = false
end)
makeBtn("Закрыть", 14, 216, 392, Color3.fromRGB(26, 31, 36), function()
	settingsModal.Visible = false
end)

-- Тактическая схема бункера 27x23 [M]
local mapModal = Instance.new("Frame")
mapModal.Size = UDim2.new(0, 560, 0, 490)
mapModal.Position = UDim2.new(0.5, -280, 0.5, -245)
mapModal.BackgroundColor3 = Color3.fromRGB(10, 14, 18)
mapModal.BorderColor3 = Color3.fromRGB(212, 164, 62)
mapModal.Visible = false
mapModal.Parent = gui

local mapHeader = Instance.new("TextLabel")
mapHeader.Size = UDim2.new(1, -20, 0, 28)
mapHeader.Position = UDim2.new(0, 12, 0, 8)
mapHeader.BackgroundTransparency = 1
mapHeader.Font = Enum.Font.Oswald
mapHeader.TextSize = 18
mapHeader.TextColor3 = Color3.fromRGB(242, 239, 232)
mapHeader.TextXAlignment = Enum.TextXAlignment.Left
mapHeader.Text = "СХЕМА ОБЪЕКТА «КОРПУС-4» (27x23) · [M] ЗАКРЫТЬ"
mapHeader.Parent = mapModal

local cellPx = 18
local mapCanvas = Instance.new("Frame")
mapCanvas.Size = UDim2.new(0, Config.MAP_WIDTH * cellPx, 0, Config.MAP_HEIGHT * cellPx)
mapCanvas.Position = UDim2.new(0.5, -(Config.MAP_WIDTH * cellPx) / 2, 0, 44)
mapCanvas.BackgroundColor3 = Color3.fromRGB(7, 10, 13)
mapCanvas.BorderSizePixel = 0
mapCanvas.Parent = mapModal

for gz = 0, Config.MAP_HEIGHT - 1 do
	for gx = 0, Config.MAP_WIDTH - 1 do
		local ch = Config.getTile(gx, gz)
		if ch ~= "#" then
			local tile = Instance.new("Frame")
			tile.Size = UDim2.new(0, cellPx - 1, 0, cellPx - 1)
			tile.Position = UDim2.new(0, gx * cellPx, 0, gz * cellPx)
			tile.BorderSizePixel = 0
			tile.BackgroundColor3 = (ch == "X") and Color3.fromRGB(160, 38, 38)
				or (ch == "D") and Color3.fromRGB(82, 67, 47)
				or Color3.fromRGB(45, 62, 72)
			tile.Parent = mapCanvas
		end
	end
end

local playerDot = Instance.new("Frame")
playerDot.Size = UDim2.new(0, 10, 0, 10)
playerDot.BackgroundColor3 = Color3.fromRGB(245, 196, 81)
playerDot.BorderSizePixel = 0
playerDot.ZIndex = 5
playerDot.Parent = mapCanvas

-- Ввод клавиш (F фонарь, R динамо, Shift бег, C присед, M схема, O настройки)
UserInputService.InputBegan:Connect(function(input, gp)
	if gp then return end
	if input.KeyCode == Enum.KeyCode.F or input.UserInputType == Enum.UserInputType.MouseButton2 then
		if not isHiding then
			flashlightOn = not flashlightOn
		end
	elseif input.KeyCode == Enum.KeyCode.R then
		isCranking = true
	elseif input.KeyCode == Enum.KeyCode.LeftShift then
		isSprinting = true
	elseif input.KeyCode == Enum.KeyCode.C then
		isCrouching = not isCrouching
	elseif input.KeyCode == Enum.KeyCode.M or input.KeyCode == Enum.KeyCode.Tab then
		mapModal.Visible = not mapModal.Visible
	elseif input.KeyCode == Enum.KeyCode.O then
		settingsModal.Visible = not settingsModal.Visible
	end
end)

UserInputService.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.R then
		isCranking = false
	elseif input.KeyCode == Enum.KeyCode.LeftShift then
		isSprinting = false
	end
end)

-- События от сервера
StateEvent.OnClientEvent:Connect(function(data)
	if type(data) ~= "table" then return end
	if data.difficulty then lastDifficulty = data.difficulty end
	if data.fusesInstalled ~= nil then fusesInstalled = data.fusesInstalled end
	if data.fusesRequired ~= nil then fusesRequired = data.fusesRequired end
	if data.fusesCarried ~= nil then fusesCarried = data.fusesCarried end
	if data.breakerPowered ~= nil then breakerPowered = data.breakerPowered end
	if data.isHiding ~= nil then
		isHiding = data.isHiding
		hidingBanner.Visible = isHiding
		if isHiding then flashlightOn = false end
	end
	if data.batteryPickup then
		if battery < 90 then
			battery = math.min(100, battery + data.batteryPickup)
		else
			spareBatteries += 1
		end
	end
	if data.proximityCue and Config.AUDIO.proximityId ~= "" then
		proxSound.Volume = settings.masterVol * settings.monsterVol
		proxSound:Play()
	end
	if data.statusMessage then
		showBanner(data.statusMessage)
	end
	if data.matchOutcome == "escaped" then
		showBanner("ПОБЕГ УДАЛСЯ! Нажмите [O] для нового забега.")
	end

	local rules = Config.DIFFICULTY_RULES[lastDifficulty] or Config.DIFFICULTY_RULES.normal
	fuseStatus.Text = breakerPowered
		and "ШЛЮЗ ОТКРЫТ · БЕГИТЕ НА ЮГ!"
		or string.format("Щиток %d/%d%s · %s (%dс)", fusesInstalled, fusesRequired, fusesCarried > 0 and (" · При себе +" .. fusesCarried) or "", rules.label, rules.installDuration)
end)

NoteEvent.OnClientEvent:Connect(function(note)
	if type(note) ~= "table" then return end
	noteTitle.Text = string.format("Журнал №%s — %s", note.number or "?", note.title or "")
	local paragraphs = type(note.body) == "table" and table.concat(note.body, "\\n\\n") or ""
	noteBody.Text = string.format("%s · %s\\n\\n%s", note.author or "", note.date or "", paragraphs)
	noteModal.Visible = true
end)

-- Скример: долгий и низкий рёв + прыжок лица твари на камеру + сильная тряска + капли крови!
JumpscareEvent.OnClientEvent:Connect(function(data)
	jumpscareActive = true
	jumpscareTimer = (type(data) == "table" and data.duration) or Config.JUMPSCARE_DURATION
	if Config.AUDIO.screamerId ~= "" then
		screamerMain.Volume = settings.masterVol * settings.monsterVol
		screamerSub.Volume = settings.masterVol * settings.monsterVol * 0.85
		screamerMain:Play()
		screamerSub:Play()
	end
	showBanner("ВАС НАСТИГЛИ В ТЕМНОТЕ · Нажмите [O] чтобы начать заново")
end)

-- Главный 60Hz цикл клиента
RunService.RenderStepped:Connect(function(dt)
	local char = LocalPlayer.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local hum = char and char:FindFirstChildOfClass("Humanoid")

	-- Обновление сектора и точки на схеме 27x23
	if hrp then
		local gx, gz = Config.worldToGrid(hrp.Position)
		sectorLabel.Text = Config.getSectorName(gx, gz)
		playerDot.Position = UDim2.new(0, gx * cellPx + 4, 0, gz * cellPx + 4)
	end

	-- Скорость ходьбы, выносливость, динамо-зарядка и расход батареи
	if hum and not isHiding then
		local moving = hum.MoveDirection.Magnitude > 0.1
		if isCranking then
			battery = math.min(100, battery + 24 * dt)
			hum.WalkSpeed = 5
			ActionEvent:FireServer({ kind = "noise", radius = 48 })
		elseif isSprinting and moving and stamina > 4 then
			isCrouching = false
			stamina = math.max(0, stamina - 26 * dt)
			hum.WalkSpeed = 17.5
			ActionEvent:FireServer({ kind = "noise", radius = 38 })
		elseif isCrouching then
			stamina = math.min(100, stamina + 18 * dt)
			hum.WalkSpeed = 6.5
		else
			stamina = math.min(100, stamina + 15 * dt)
			hum.WalkSpeed = 11
		end
	end

	if flashlightOn and not isHiding then
		battery = math.max(0, battery - 1.35 * dt)
		if battery < 8 and spareBatteries > 0 then
			spareBatteries -= 1
			battery = math.min(100, battery + Config.BATTERY_RECHARGE)
			showBanner("Запасная батарейка установлена (+45%)")
		end
	end

	if spotLight then
		spotLight.Enabled = flashlightOn and battery > 0.5 and not isHiding
		spotLight.Brightness = battery < 18 and (math.sin(os.clock() * 34) > 0 and 2.4 or 0.3) or 3.2
	end

	batText.Text = string.format("ФОНАРЬ [F] · %s · %d%%%s", isCranking and "ДИНАМО" or (flashlightOn and "ВКЛ" or "ВЫКЛ"), math.floor(battery), spareBatteries > 0 and (" +" .. spareBatteries) or "")
	batFill.Size = UDim2.new(math.clamp(battery / 100, 0, 1), 0, 1, 0)
	stamText.Text = string.format("СИЛЫ [SHIFT] · %d%%", math.floor(stamina))
	stamFill.Size = UDim2.new(math.clamp(stamina / 100, 0, 1), 0, 1, 0)

	-- Тишина напряжения и лёгкая дрожь камеры, когда монстр рядом
	local stalker = workspace:FindFirstChild("Korpus4Runtime") and workspace.Korpus4Runtime:FindFirstChild("StalkerMonster")
	local stalkerRoot = stalker and stalker:FindFirstChild("Root") :: BasePart?
	if stalkerRoot and hrp and not jumpscareActive then
		local dist = (stalkerRoot.Position - hrp.Position).Magnitude
		local tension = math.clamp(1 - dist / 46, 0, 1)
		ambientSound.Volume = settings.masterVol * settings.ambientVol * (1 - tension * 0.94)
		if tension > 0.15 and Camera then
			local shake = tension * tension * 0.14
			Camera.CFrame = Camera.CFrame * CFrame.Angles((math.random() - 0.5) * shake * 0.25, (math.random() - 0.5) * shake * 0.25, 0)
		end
	end

	-- Анимация скримера: сильная тряска камеры, приближение лица монстра и капли крови!
	if jumpscareActive and Camera then
		jumpscareTimer -= dt
		local t = 1 - math.clamp(jumpscareTimer / Config.JUMPSCARE_DURATION, 0, 1)
		local shakeAmp = 0.28 * (1 - t * 0.4)
		if stalkerRoot then
			local skull = stalker and stalker:FindFirstChild("Skull") :: BasePart?
			local facePos = skull and skull.Position or stalkerRoot.Position
			local camPos = facePos + (stalkerRoot.CFrame.LookVector * math.max(2.1, 4.6 - t * 4.2))
			Camera.CameraType = Enum.CameraType.Scriptable
			Camera.CFrame = CFrame.lookAt(camPos, facePos) * CFrame.Angles((math.random() - 0.5) * shakeAmp, (math.random() - 0.5) * shakeAmp, (math.random() - 0.5) * shakeAmp)
		end
		bloodOverlay.BackgroundTransparency = 0.65 + math.sin(os.clock() * 28) * 0.12
		for _, child in ipairs(bloodOverlay:GetChildren()) do
			if child:IsA("Frame") then
				child.BackgroundTransparency = math.clamp(0.18 + (1 - math.min(1, t * 3)) * 0.8, 0.12, 1)
			end
		end
		if jumpscareTimer <= 0 then
			jumpscareActive = false
			Camera.CameraType = Enum.CameraType.Custom
			bloodOverlay.BackgroundTransparency = 1
			for _, child in ipairs(bloodOverlay:GetChildren()) do
				if child:IsA("Frame") then child.BackgroundTransparency = 1 end
			end
		end
	end
end)
`;
}
