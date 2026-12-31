import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import * as fs from "fs";
import { JSDOM } from "jsdom";
import { tmpdir } from "os";
import { join } from "path";
import * as si from "systeminformation";
import { startFileManagerServer } from "../src/features/filemanager/fmServer";
import {
  SYSINFO_PROBE_CATALOG,
  buildPlatformHighlights,
  collectSysinfoOverview,
  collectSysinfoSection,
  diffSysinfoSnapshots,
  formatBytes,
  formatDurationSec,
  formatSysinfoReport,
  runSysinfoProbe,
  type SysinfoOverview,
} from "../src/features/filemanager/fmSysinfo";

describe("System Information pure helpers & cross-platform highlights", () => {
  test("formatBytes and formatDurationSec format values cleanly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(16 * 1024 * 1024 * 1024)).toBe("16.0 GB");
    expect(formatDurationSec(45)).toBe("45s");
    expect(formatDurationSec(3665)).toBe("1h 1m");
    expect(formatDurationSec(90060)).toBe("1d 1h 1m");
  });

  test("buildPlatformHighlights adapts to Windows (win32), Linux (linux), and macOS (darwin)", () => {
    const win = buildPlatformHighlights(
      "win32",
      {
        distro: "Microsoft Windows 11 Pro",
        release: "10.0.22631",
        codename: "",
        kernel: "10.0.22631",
        arch: "x64",
        uefi: true,
        hypervisor: "Hyper-V",
        shell: "powershell.exe",
      },
      [
        { mount: "C:", type: "NTFS", fs: "C:" },
        { mount: "D:", type: "NTFS", fs: "D:" },
      ],
    );
    expect(win.family).toBe("windows");
    expect(
      win.highlights.some(
        ([k, v]) => k === "Drive Letters" && v.includes("C:"),
      ),
    ).toBe(true);
    expect(
      win.highlights.some(([k, v]) => k === "Boot Firmware" && v === "UEFI"),
    ).toBe(true);

    const lin = buildPlatformHighlights(
      "linux",
      {
        distro: "Ubuntu",
        release: "24.04",
        codename: "noble",
        kernel: "6.8.0-generic",
        arch: "x64",
        uefi: true,
        hypervisor: "",
        shell: "/bin/bash",
      },
      [{ mount: "/", type: "ext4", fs: "/dev/nvme0n1p2" }],
    );
    expect(lin.family).toBe("unix");
    expect(
      lin.highlights.some(
        ([k, v]) => k === "Root Filesystem" && v.includes("ext4"),
      ),
    ).toBe(true);

    const mac = buildPlatformHighlights(
      "darwin",
      {
        distro: "macOS",
        release: "15.1",
        codename: "Sequoia",
        kernel: "24.1.0",
        arch: "arm64",
        uefi: true,
        hypervisor: "",
        shell: "/bin/zsh",
      },
      [{ mount: "/", type: "APFS", fs: "/dev/disk3s1s1" }],
    );
    expect(mac.family).toBe("unix");
    expect(
      mac.highlights.some(
        ([k, v]) => k === "Silicon / Arch" && v.includes("Apple Silicon"),
      ),
    ).toBe(true);
  });

  test("diffSysinfoSnapshots and formatSysinfoReport handle JSON, CSV, Markdown, and HTML", () => {
    const before = { cpu: { load: 12.5, temp: 48 }, usb: ["Keyboard"] };
    const after = {
      cpu: { load: 34.0, temp: 48 },
      usb: ["Keyboard", "YubiKey"],
    };
    const diff = diffSysinfoSnapshots(before, after);
    expect(diff.changed).toEqual([{ path: "cpu.load", from: 12.5, to: 34.0 }]);
    expect(diff.added).toEqual([{ path: "usb[1]", value: "YubiKey" }]);
    expect(diff.unchanged).toBe(2);

    expect(formatSysinfoReport("CPU", after, "json", "darwin")).toContain(
      '"load": 34',
    );
    expect(formatSysinfoReport("CPU", after, "csv", "darwin")).toContain(
      "cpu.load,34",
    );
    expect(formatSysinfoReport("CPU", after, "md", "darwin")).toContain(
      "# System report: `CPU`",
    );
    expect(formatSysinfoReport("CPU", after, "html", "darwin")).toContain(
      "<!DOCTYPE html>",
    );
  });
});

describe("File Manager System Information API operations", () => {
  const HOME = fs.mkdtempSync(join(tmpdir(), "fm-sysinfo-home-"));
  const DATA = fs.mkdtempSync(join(tmpdir(), "fm-sysinfo-data-"));
  let srv: ReturnType<typeof startFileManagerServer>;

  const mockOverview: SysinfoOverview = {
    timestamp: 1700000000000,
    platform: "win32",
    osLabel: "Windows",
    os: {
      distro: "Windows 11 Pro",
      release: "10.0.22631",
      codename: "23H2",
      kernel: "10.0.22631",
      arch: "x64",
      hostname: "RAD-WORKSTATION",
      fqdn: "RAD-WORKSTATION.local",
      serial: "SN-12345",
      uefi: true,
      hypervisor: "Hyper-V",
      uptimeSec: 7200,
      uptimeFormatted: "2h 0m",
      shell: "powershell.exe",
      user: "alice",
      homeDir: HOME,
      bunVersion: "1.4.2",
      nodeVersion: "22.0.0",
    },
    cpu: {
      manufacturer: "AMD",
      brand: "Ryzen 9 7950X",
      speedGhz: 4.5,
      speedMaxGhz: 5.7,
      physicalCores: 16,
      logicalCores: 32,
      processors: 1,
      socket: "AM5",
      loadPercent: 24.5,
      loadUserPercent: 18.0,
      loadSystemPercent: 6.5,
      loadAvg1m: 2.1,
      loadAvg5m: 1.8,
      loadAvg15m: 1.5,
      tempMainC: 54.2,
      tempMaxC: 61.0,
      pressurePercent: 1.4,
      perCoreLoads: [20, 30, 15, 40],
    },
    memory: {
      totalBytes: 32 * 1024 * 1024 * 1024,
      usedBytes: 12 * 1024 * 1024 * 1024,
      freeBytes: 20 * 1024 * 1024 * 1024,
      availableBytes: 20 * 1024 * 1024 * 1024,
      activeBytes: 12 * 1024 * 1024 * 1024,
      compressedBytes: 268435456,
      pressurePercent: 0.8,
      usedPercent: 37.5,
      swapTotalBytes: 8 * 1024 * 1024 * 1024,
      swapUsedBytes: 1 * 1024 * 1024 * 1024,
      swapPercent: 12.5,
    },
    battery: {
      hasBattery: true,
      percent: 88,
      isCharging: true,
      acConnected: true,
      timeRemainingMin: 120,
      cycleCount: 42,
      model: "RAD-Bat",
      manufacturer: "Codecaine",
    },
    disks: [
      {
        fs: "C:",
        type: "NTFS",
        mount: "C:",
        sizeBytes: 1000 * 1024 * 1024 * 1024,
        usedBytes: 400 * 1024 * 1024 * 1024,
        availableBytes: 600 * 1024 * 1024 * 1024,
        usePercent: 40.0,
        rw: true,
      },
    ],
    network: [
      {
        iface: "Ethernet0",
        ip4: "192.168.1.50",
        ip6: "fe80::1",
        mac: "00:11:22:33:44:55",
        internal: false,
        default: true,
        type: "wired",
        speedMbps: 2500,
        operstate: "up",
      },
    ],
    graphics: {
      controllers: [
        {
          vendor: "NVIDIA",
          model: "RTX 4090",
          vramMb: 24576,
          bus: "PCIe",
          driverVersion: "551.23",
        },
      ],
      displays: [
        {
          model: "Studio Display",
          main: true,
          builtin: false,
          connection: "DP",
          resolutionX: 3840,
          resolutionY: 2160,
          refreshRate: 144,
        },
      ],
    },
    platformDetails: {
      family: "windows",
      summary: "Windows NT / CIM / WMI hardware & system telemetry",
      highlights: [["OS Family", "Windows NT (win32)"]],
    },
  };

  beforeAll(() => {
    srv = startFileManagerServer({
      port: 0,
      context: {
        platform: process.platform === "win32" ? "win32" : "darwin",
        home: HOME,
        dataDir: DATA,
        sysinfo: {
          getOverview: async () => mockOverview,
          runProbe: async (method, param) => ({
            method,
            param,
            manufacturer: "Codecaine Hardware Labs",
            status: "ok",
          }),
        },
      },
    });
  });

  afterAll(() => {
    srv.stop(true);
    fs.rmSync(HOME, { recursive: true, force: true });
    fs.rmSync(DATA, { recursive: true, force: true });
  });

  const post = async (op: string, body: object) => {
    const res = await fetch(`http://127.0.0.1:${srv.port}/api/${op}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-fm-token": srv.token },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as any };
  };

  test("sysinfo/overview returns KPI summary, sections, and probe catalog", async () => {
    const res = await post("sysinfo/overview", {});
    expect(res.status).toBe(200);
    expect(res.json.overview.os.hostname).toBe("RAD-WORKSTATION");
    expect(res.json.overview.cpu.brand).toBe("Ryzen 9 7950X");
    expect(res.json.catalog.length).toBe(84);
    expect(res.json.catalog.length).toBe(SYSINFO_PROBE_CATALOG.length);
    const catalogMethods = new Set(
      res.json.catalog.map((c: { method: string }) => c.method),
    );
    for (const m of [
      "networkRoutes",
      "diskSpeed",
      "inetSpeed",
      "powerShellStart",
      "powerShellRelease",
    ]) {
      expect(catalogMethods.has(m)).toBe(true);
    }
  });

  test("sysinfo/section returns structured facts and tables", async () => {
    const ovSec = await post("sysinfo/section", { section: "overview" });
    expect(ovSec.status).toBe(200);
    expect(ovSec.json.tables.length).toBe(2);

    const badSec = await post("sysinfo/section", { section: "invalid-sec" });
    expect(badSec.status).toBe(400);
  });

  test("sysinfo/probe runs allowed catalog probes and rejects unknown methods", async () => {
    const probeRes = await post("sysinfo/probe", { method: "system" });
    expect(probeRes.status).toBe(200);
    expect(probeRes.json.method).toBe("system");
    expect(
      probeRes.json.flatRows.some(
        ([k, v]: [string, string]) =>
          k === "manufacturer" && v === "Codecaine Hardware Labs",
      ),
    ).toBe(true);

    const routesRes = await post("sysinfo/probe", { method: "networkRoutes" });
    expect(routesRes.status).toBe(200);
    expect(routesRes.json.method).toBe("networkRoutes");

    const badProbe = await post("sysinfo/probe", { method: "rm_rf" });
    expect(badProbe.status).toBe(400);
  });

  test("sysinfo/diff, sysinfo/export, and sysinfo/save work across formats without overwriting", async () => {
    const diffRes = await post("sysinfo/diff", {
      before: { ramUsed: 100 },
      after: { ramUsed: 150 },
    });
    expect(diffRes.status).toBe(200);
    expect(diffRes.json.diff.changed.length).toBe(1);

    for (const fmt of ["json", "csv", "md", "html"]) {
      const expRes = await post("sysinfo/export", {
        format: fmt,
        section: "overview",
      });
      expect(expRes.status).toBe(200);
      expect(expRes.json.text.length).toBeGreaterThan(20);
    }

    const save1 = await post("sysinfo/save", {
      folder: HOME,
      format: "md",
      name: "my-sys-report",
    });
    const save2 = await post("sysinfo/save", {
      folder: HOME,
      format: "md",
      name: "my-sys-report",
    });
    expect(save1.status).toBe(200);
    expect(save2.status).toBe(200);
    expect(save1.json.name).toBe("my-sys-report.md");
    expect(save2.json.name).toBe("my-sys-report (2).md");
  });
});

describe("systeminformation v6.6.2 parity (wearPercent, compressed, pressure)", () => {
  test("probe catalog descriptions document NVMe wear %, compressed RAM, and PSI stall pressure", () => {
    const byMethod = new Map(SYSINFO_PROBE_CATALOG.map((c) => [c.method, c]));
    expect(byMethod.get("diskLayout")?.description.toLowerCase()).toContain(
      "wear %",
    );
    expect(byMethod.get("mem")?.description.toLowerCase()).toContain(
      "compressed ram",
    );
    expect(byMethod.get("mem")?.description.toLowerCase()).toContain("psi");
    expect(byMethod.get("cpuCurrentLoad")?.description.toLowerCase()).toContain(
      "psi",
    );
    expect(byMethod.get("currentLoad")?.description.toLowerCase()).toContain(
      "psi",
    );
  });

  test("collectSysinfoOverview and section collectors normalize v6.6.2 telemetry fields", async () => {
    const prevShot = process.env.SCREENSHOT_MODE;
    delete process.env.SCREENSHOT_MODE;
    const spies = [
      spyOn(si, "cpuCurrentLoad").mockResolvedValue({
        avgLoad: 1.2,
        currentLoad: 25.4,
        currentLoadUser: 18.2,
        currentLoadSystem: 7.2,
        pressure: 2.34,
        cpus: [{ load: 25.4, loadUser: 18.2, loadSystem: 7.2 }],
      } as any),
      spyOn(si, "mem").mockResolvedValue({
        total: 32 * 1024 * 1024 * 1024,
        free: 16 * 1024 * 1024 * 1024,
        used: 16 * 1024 * 1024 * 1024,
        active: 14 * 1024 * 1024 * 1024,
        available: 16 * 1024 * 1024 * 1024,
        buffcache: 2 * 1024 * 1024 * 1024,
        compressed: 536870912,
        pressure: 1.76,
        swaptotal: 4 * 1024 * 1024 * 1024,
        swapused: 0,
        swapfree: 4 * 1024 * 1024 * 1024,
      } as any),
      spyOn(si, "memLayout").mockResolvedValue([] as any),
      spyOn(si, "cpuTemperature").mockResolvedValue({
        main: 52,
        max: 60,
      } as any),
      spyOn(si, "cpuCurrentSpeed").mockResolvedValue({
        avg: 3.4,
        cores: [3.4],
      } as any),
      spyOn(si, "npu").mockResolvedValue([] as any),
      spyOn(si, "fans").mockResolvedValue([] as any),
      spyOn(si, "battery").mockResolvedValue({ hasBattery: false } as any),
      spyOn(si, "fsSize").mockResolvedValue([] as any),
      spyOn(si, "blockDevices").mockResolvedValue([] as any),
      spyOn(si, "disksIO").mockResolvedValue({
        rIO: 10,
        wIO: 5,
        rIO_sec: 1,
        wIO_sec: 1,
      } as any),
      spyOn(si, "networkInterfaces").mockResolvedValue([] as any),
      spyOn(si, "diskLayout").mockResolvedValue([
        {
          device: "/dev/nvme0n1",
          name: "NVMe SSD 1TB",
          vendor: "Samsung",
          type: "NVMe",
          interfaceType: "PCIe",
          size: 1000 * 1024 * 1024 * 1024,
          smartStatus: "Ok",
          wearPercent: 7,
        },
        {
          device: "/dev/sda",
          name: "SATA Disk",
          vendor: "WD",
          type: "HD",
          interfaceType: "SATA",
          size: 2000 * 1024 * 1024 * 1024,
          smartStatus: "Ok",
          wearPercent: null,
        },
      ] as any),
    ];

    try {
      const ov = await collectSysinfoOverview("linux");
      expect(ov.cpu.pressurePercent).toBe(2.3);
      expect(ov.memory.compressedBytes).toBe(536870912);
      expect(ov.memory.pressurePercent).toBe(1.8);

      const ovSec = await collectSysinfoSection("overview", "linux");
      expect(ovSec.facts).toContainEqual(["CPU Pressure (10s PSI)", "2.3%"]);
      expect(ovSec.facts).toContainEqual(["Compressed Memory", "512 MB"]);
      expect(ovSec.facts).toContainEqual(["Memory Pressure (10s PSI)", "1.8%"]);

      const cpuSec = await collectSysinfoSection("cpu", "linux");
      expect(cpuSec.facts).toContainEqual(["CPU Pressure (10s PSI)", "2.3%"]);

      const memSec = await collectSysinfoSection("memory", "linux");
      expect(memSec.facts).toContainEqual(["Compressed Memory", "512 MB"]);
      expect(memSec.facts).toContainEqual([
        "Memory Pressure (10s PSI)",
        "1.8%",
      ]);
      expect((memSec.raw.mem as any).compressed).toBe(536870912);
      expect((memSec.raw.mem as any).pressure).toBe(1.8);

      const disksSec = await collectSysinfoSection("disks", "linux");
      expect(disksSec.facts).toContainEqual([
        "Drive Wear (Max Life Used)",
        "7% used",
      ]);
      const physicalTable = disksSec.tables.find(
        (t) => t.title === "Physical Drives",
      );
      expect(physicalTable?.columns).toContain("Wear / Life Used");
      expect(physicalTable?.rows[0]?.at(-1)).toBe("7% used");
      expect(physicalTable?.rows[1]?.at(-1)).toBe("—");
      expect((disksSec.raw.diskLayout as any[])[0].wearPercent).toBe(7);
      expect((disksSec.raw.diskLayout as any[])[1].wearPercent).toBeNull();
    } finally {
      for (const s of spies) s.mockRestore();
      if (prevShot === undefined) delete process.env.SCREENSHOT_MODE;
      else process.env.SCREENSHOT_MODE = prevShot;
    }
  });

  test("SCREENSHOT_MODE=1 sets synthetic wearPercent=3 and compressed=268435456", async () => {
    const prevShot = process.env.SCREENSHOT_MODE;
    process.env.SCREENSHOT_MODE = "1";
    const spies = [
      spyOn(si, "cpuCurrentLoad").mockResolvedValue({
        currentLoad: 12,
        pressure: null,
        cpus: [{ load: 12 }],
      } as any),
      spyOn(si, "mem").mockResolvedValue({
        total: 16 * 1024 * 1024 * 1024,
        free: 8 * 1024 * 1024 * 1024,
        available: 8 * 1024 * 1024 * 1024,
        compressed: null,
        pressure: null,
        swaptotal: 0,
        swapused: 0,
        swapfree: 0,
      } as any),
      spyOn(si, "memLayout").mockResolvedValue([] as any),
      spyOn(si, "cpuTemperature").mockResolvedValue({
        main: null,
        max: null,
      } as any),
      spyOn(si, "battery").mockResolvedValue({ hasBattery: false } as any),
      spyOn(si, "fsSize").mockResolvedValue([] as any),
      spyOn(si, "blockDevices").mockResolvedValue([] as any),
      spyOn(si, "disksIO").mockResolvedValue({} as any),
      spyOn(si, "networkInterfaces").mockResolvedValue([] as any),
      spyOn(si, "diskLayout").mockResolvedValue([
        {
          device: "disk0",
          name: "NVMe Drive",
          vendor: "Studio",
          type: "NVMe",
          interfaceType: "PCIe",
          size: 1000000000000,
          smartStatus: "Ok",
          wearPercent: null,
          serialNum: "REAL-SERIAL-1234",
        },
      ] as any),
    ];

    try {
      const ov = await collectSysinfoOverview("darwin");
      expect(ov.memory.compressedBytes).toBe(268435456);
      expect(ov.memory.pressurePercent).toBeNull();
      expect(ov.cpu.pressurePercent).toBeNull();

      const memSec = await collectSysinfoSection("memory", "darwin");
      expect(memSec.facts).toContainEqual(["Compressed Memory", "256 MB"]);
      expect((memSec.raw.mem as any).compressed).toBe(268435456);

      const disksSec = await collectSysinfoSection("disks", "darwin");
      expect(disksSec.facts).toContainEqual([
        "Drive Wear (Max Life Used)",
        "3% used",
      ]);
      const physicalTable = disksSec.tables.find(
        (t) => t.title === "Physical Drives",
      );
      expect(physicalTable?.rows[0]?.at(-1)).toBe("3% used");
      expect((disksSec.raw.diskLayout as any[])[0].wearPercent).toBe(3);
      expect(JSON.stringify(disksSec.raw)).not.toContain("REAL-SERIAL-1234");

      const diskProbe = await runSysinfoProbe("diskLayout", "", "darwin", {
        runProbe: async () => [
          { device: "disk0", wearPercent: null, serialNum: "SN-999" },
        ],
      });
      expect((diskProbe.data as any[])[0].wearPercent).toBe(3);
      expect(JSON.stringify(diskProbe.data)).not.toContain("SN-999");

      const memProbe = await runSysinfoProbe("mem", "", "darwin", {
        runProbe: async () => ({ total: 1024, compressed: null }),
      });
      expect((memProbe.data as any).compressed).toBe(268435456);
    } finally {
      for (const s of spies) s.mockRestore();
      if (prevShot === undefined) delete process.env.SCREENSHOT_MODE;
      else process.env.SCREENSHOT_MODE = prevShot;
    }
  });

  test("sysinfoView renders compressed RAM, PSI pills, and Wear / Life Used table cells", async () => {
    const dom = new JSDOM("<!doctype html><html><body></body></html>");
    const prevDocument = globalThis.document;
    const prevNode = globalThis.Node;
    globalThis.document = dom.window.document as any;
    globalThis.Node = dom.window.Node as any;

    try {
      const { renderSectionContent, renderSysinfoKpis } =
        await import("../resources/file_manager/ui/sysinfoView.js");

      const kpiEl = dom.window.document.createElement("div");
      const baseOverview = {
        platform: "linux",
        cpu: {
          brand: "Test CPU",
          physicalCores: 8,
          logicalCores: 16,
          loadPercent: 32.5,
          tempMainC: 50,
          pressurePercent: 0,
        },
        memory: {
          totalBytes: 32 * 1024 * 1024 * 1024,
          usedBytes: 16 * 1024 * 1024 * 1024,
          usedPercent: 50,
          compressedBytes: 268435456,
          pressurePercent: 1.5,
        },
        disks: [],
        network: [],
        battery: { hasBattery: false },
      };

      renderSysinfoKpis(kpiEl, baseOverview);
      const cards = kpiEl.querySelectorAll(".sys-kpi-card");
      expect(cards[0]?.textContent).toContain("PSI 0.0%");
      expect(cards[1]?.textContent).toContain("Compressed: 256 MB");
      expect(cards[1]?.textContent).toContain("PSI 1.5%");

      renderSysinfoKpis(kpiEl, {
        ...baseOverview,
        cpu: { ...baseOverview.cpu, pressurePercent: null },
        memory: {
          ...baseOverview.memory,
          compressedBytes: 0,
          pressurePercent: null,
        },
      });
      const nullCards = kpiEl.querySelectorAll(".sys-kpi-card");
      expect(nullCards[0]?.textContent).not.toContain("PSI");
      expect(nullCards[1]?.textContent).not.toContain("Compressed:");
      expect(nullCards[1]?.textContent).not.toContain("PSI");

      const hostEl = dom.window.document.createElement("div");
      renderSectionContent(
        hostEl,
        {
          section: "disks",
          facts: [["Drive Wear (Max Life Used)", "3% used"]],
          tables: [
            {
              title: "Physical Drives",
              columns: ["Device", "Name", "SMART Status", "Wear / Life Used"],
              rows: [
                ["disk0", "NVMe 1TB", "Ok", "3% used"],
                ["disk1", "HDD 2TB", "Ok", "—"],
              ],
            },
          ],
        },
        baseOverview,
        "",
      );
      expect(hostEl.textContent).toContain("Wear / Life Used");
      expect(hostEl.textContent).toContain("3% used");
      expect(hostEl.textContent).toContain("—");
    } finally {
      globalThis.document = prevDocument;
      globalThis.Node = prevNode;
      dom.window.close();
    }
  });
});

describe("systeminformation v6.8.0 parity (platformSecurity, inodes, disksIO.disks, dnsServers, vendorId, rebootRequired, Docker & VMs)", () => {
  test("hardware, disks, network, peripherals, software, and virtualization sections surface all v6.1-v6.8 telemetry cleanly", async () => {
    const prevShot = process.env.SCREENSHOT_MODE;
    process.env.SCREENSHOT_MODE = "1";
    const spies = [
      spyOn(si, "system").mockResolvedValue({
        manufacturer: "Studio",
        model: "Workstation",
        version: "1.0",
        serial: "REAL-SER",
        uuid: "REAL-UUID",
        virtual: false,
      } as any),
      spyOn(si, "bios").mockResolvedValue({
        vendor: "Studio Firmware",
        version: "2.4",
        releaseDate: "2026-12-01",
      } as any),
      spyOn(si, "baseboard").mockResolvedValue({
        manufacturer: "Studio",
        model: "RAD-B650",
        memSlots: 4,
      } as any),
      spyOn(si, "chassis").mockResolvedValue({ type: "Desktop" } as any),
      spyOn(si, "uuid").mockResolvedValue({
        os: "REAL-OS-UUID",
        hardware: "REAL-HW-UUID",
      } as any),
      spyOn(si, "pci").mockResolvedValue([] as any),
      spyOn(si, "thunderbolt").mockResolvedValue([] as any),
      spyOn(si, "platformSecurity").mockResolvedValue({
        secureBoot: { enabled: true, level: "full", ca2023: true },
        securityChip: {
          type: "apple-silicon",
          vendor: "Apple",
          model: "Apple M4 Pro",
          firmwareVersion: "mBoot-1",
        },
        dmaProtection: true,
        os: { sip: true, ssv: true, vbs: null, hvci: null, lockdown: "" },
      } as any),
      spyOn(si, "fsSize").mockResolvedValue([
        {
          fs: "/dev/disk1s1",
          type: "APFS",
          size: 1000000000000,
          used: 420000000000,
          available: 580000000000,
          use: 42.0,
          mount: "/",
          rw: true,
          inodes: 10000000,
          inodesUsed: 1250000,
          inodesUse: 12.5,
        },
      ] as any),
      spyOn(si, "blockDevices").mockResolvedValue([] as any),
      spyOn(si, "diskLayout").mockResolvedValue([] as any),
      spyOn(si, "disksIO").mockResolvedValue({
        rIO: 100,
        wIO: 50,
        rIO_sec: 10,
        wIO_sec: 5,
        disks: [
          {
            device: "disk0",
            rIO: 100,
            wIO: 50,
            rIO_sec: 10,
            wIO_sec: 5,
            busyPercent: 2.4,
          },
        ],
      } as any),
      spyOn(si, "networkInterfaces").mockResolvedValue([
        {
          iface: "en0",
          default: true,
          ip4: "10.0.0.55",
          ip6: "fe80::1234",
          mac: "aa:bb:cc:dd:ee:ff",
          internal: false,
          type: "wireless",
          speed: 1200,
          mtu: 1500,
          operstate: "up",
          dnsServers: ["10.0.0.1", "127.0.0.1"],
        },
      ] as any),
      spyOn(si, "networkStats").mockResolvedValue([] as any),
      spyOn(si, "networkGatewayDefault").mockResolvedValue("10.0.0.1" as any),
      spyOn(si, "networkRoutes").mockResolvedValue([] as any),
      spyOn(si, "usb").mockResolvedValue([] as any),
      spyOn(si, "bluetoothDevices").mockResolvedValue([] as any),
      spyOn(si, "printer").mockResolvedValue([] as any),
      spyOn(si, "battery").mockResolvedValue([] as any),
      spyOn(si, "camera").mockResolvedValue([
        {
          name: "Studio Cam",
          vendor: "Apple",
          vendorId: "0x05ac",
          connection: "internal",
          serial: "CAM-SER-1",
        },
      ] as any),
      spyOn(si, "keyboard").mockResolvedValue([
        {
          name: "Studio Keys",
          vendor: "Logitech",
          vendorId: "0x046d",
          connection: "usb",
          serial: "",
        },
      ] as any),
      spyOn(si, "mouse").mockResolvedValue([] as any),
      spyOn(si, "serialPorts").mockResolvedValue([] as any),
      spyOn(si, "osInfo").mockResolvedValue({
        distro: "Ubuntu",
        release: "24.04",
        kernel: "6.8",
        arch: "x64",
        hostname: "my-real-host",
        displayServer: "wayland",
        hwAcceleration: ["vulkan", "cuda"],
        rebootRequired: true,
      } as any),
      spyOn(si, "versions").mockResolvedValue({ node: "22.0.0" } as any),
      spyOn(si, "users").mockResolvedValue([] as any),
      spyOn(si, "processFocused").mockResolvedValue(null as any),
      spyOn(si, "npm").mockResolvedValue([] as any),
      spyOn(si, "dockerInfo").mockResolvedValue({
        serverVersion: "27.3.1",
        operatingSystem: "Docker Desktop",
        containers: 2,
        containersRunning: 1,
        images: 3,
      } as any),
      spyOn(si, "dockerContainers").mockResolvedValue([
        {
          id: "abcdef1234567890",
          name: "studio-api",
          image: "studio/api:latest",
          state: "running",
          status: "Up 2 hours",
        },
      ] as any),
      spyOn(si, "dockerStacks").mockResolvedValue([
        {
          name: "studio",
          workingDir: "/srv/studio",
          services: ["api", "db"],
          containersRunning: 2,
          containersTotal: 2,
        },
      ] as any),
      spyOn(si, "dockerPorts").mockResolvedValue([
        {
          containerName: "studio-api",
          ip: "10.0.0.55",
          port: 8080,
          containerPort: 8080,
          protocol: "tcp",
          state: "running",
        },
      ] as any),
      spyOn(si, "dockerUpdates").mockResolvedValue([
        {
          name: "studio-api",
          image: "studio/api:latest",
          updateAvailable: true,
        },
      ] as any),
      spyOn(si, "vboxInfo").mockResolvedValue([] as any),
    ];

    try {
      const hw = await collectSysinfoSection("hardware", "darwin");
      expect(hw.facts).toContainEqual([
        "Secure Boot",
        "Enabled (full) · CA 2023",
      ]);
      expect(hw.facts).toContainEqual(["DMA Protection", "Enabled"]);
      expect(hw.facts).toContainEqual([
        "OS Integrity & Access Control",
        "SIP · SSV",
      ]);

      const disks = await collectSysinfoSection("disks", "darwin");
      const fsTable = disks.tables.find(
        (t) => t.title === "Mounted Filesystems",
      );
      expect(fsTable?.columns).toContain("Inodes");
      expect(fsTable?.rows[0]).toContain("12.50%");
      const perDisk = disks.tables.find((t) => t.title === "Per-Disk Live I/O");
      expect(perDisk).toBeDefined();
      expect(perDisk?.rows[0]).toEqual([
        "disk0",
        "100",
        "50",
        "10",
        "5",
        "2.4%",
      ]);

      const net = await collectSysinfoSection("network", "darwin");
      const nicTable = net.tables.find(
        (t) => t.title === "Network Interfaces (NICs)",
      );
      expect(nicTable?.columns).toContain("DNS Servers");
      expect(nicTable?.rows[0]?.[3]).toBe("192.168.1.*** (Masked), 127.0.0.1");
      expect(JSON.stringify(net.raw)).not.toContain("10.0.0.1");

      const periph = await collectSysinfoSection("peripherals", "darwin");
      const hidTable = periph.tables.find(
        (t) => t.title === "Cameras, Keyboards & Pointing Devices",
      );
      expect(hidTable?.columns).toContain("Vendor ID");
      expect(hidTable?.rows[0]).toContain("0x05ac");
      expect(hidTable?.rows[1]).toContain("0x046d");

      const sw = await collectSysinfoSection("software", "linux");
      expect(sw.facts).toContainEqual(["Display Server", "wayland"]);
      expect(sw.facts).toContainEqual([
        "Hardware Acceleration",
        "vulkan, cuda",
      ]);
      expect(sw.facts).toContainEqual([
        "Reboot Required",
        "Yes (Reboot Pending)",
      ]);

      const virt = await collectSysinfoSection("virtualization", "linux");
      expect(virt.facts).toContainEqual([
        "Docker Engine",
        "v27.3.1 (Docker Desktop)",
      ]);
      expect(virt.facts).toContainEqual(["Docker Stacks", "1"]);
      expect(virt.facts).toContainEqual(["Published Docker Ports", "1"]);
      expect(virt.facts).toContainEqual(["Pending Image Updates", "1"]);
      const portsTable = virt.tables.find(
        (t) => t.title === "Published Docker Port Bindings",
      );
      expect(portsTable?.rows[0]?.[1]).toBe("192.168.1.*** (Masked)");
    } finally {
      for (const s of spies) s.mockRestore();
      if (prevShot === undefined) delete process.env.SCREENSHOT_MODE;
      else process.env.SCREENSHOT_MODE = prevShot;
    }
  });
});
