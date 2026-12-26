# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.16"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.16/bun-rad-studio-v1.6.16-macos-arm64.tar.gz"
      sha256 "a7e60c5dc7633ed34a6ee4db0f50fa538beaece4241209d5b72224ba439bff3a"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.16/bun-rad-studio-v1.6.16-macos-x64.tar.gz"
      sha256 "99b5f145f6b41d179562a74f165ea2229593607cda0bba821c7a4b5adcd8984b"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.16/bun-rad-studio-v1.6.16-linux-arm64.tar.gz"
      sha256 "cc236000add2df9e36cd097b67f34300bcbbb0dc4077ae48ff518e8b02f09c84"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.16/bun-rad-studio-v1.6.16-linux-x64.tar.gz"
      sha256 "91130c8b69bffd78670656fde01b913bc83be933ebb18d3c9a19e3a005e66288"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
