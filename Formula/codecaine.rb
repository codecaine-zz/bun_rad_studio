# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.10"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.10/bun-rad-studio-v1.6.10-macos-arm64.tar.gz"
      sha256 "d9a374db55e3fb62bd57bccdf6aa398c4d2c7e10bd03255cdae2743da2ace97c"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.10/bun-rad-studio-v1.6.10-macos-x64.tar.gz"
      sha256 "007447dee9ec65611d6ff65d69ce493e6b6e15f907ab39e780724b4ee35b1483"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.10/bun-rad-studio-v1.6.10-linux-arm64.tar.gz"
      sha256 "924bbbf0ab59ac845a2647047834f5d71ae40f35c42e43be5d31c92f8d20c353"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.10/bun-rad-studio-v1.6.10-linux-x64.tar.gz"
      sha256 "21b3d193504a0c3ba6f3033ec1fbd4578c98b7d3e07d629879f13bb7c4e930a1"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
