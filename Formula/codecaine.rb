# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.22"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.22/bun-rad-studio-v1.6.22-macos-arm64.tar.gz"
      sha256 "3cd453e4e8f0a6a6d99e89edbddea1c844cb60a7b16d7f6b00a9a7c25244e05f"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.22/bun-rad-studio-v1.6.22-macos-x64.tar.gz"
      sha256 "0fe53251fab45f6da7032ba90ec0a204e227821a582e9af21d04d9edcaaadd24"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.22/bun-rad-studio-v1.6.22-linux-arm64.tar.gz"
      sha256 "7233836fff276123b064826dc936615e170d525ec25e3b80000c73a1dfeaed66"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.22/bun-rad-studio-v1.6.22-linux-x64.tar.gz"
      sha256 "b3d34441ca808b84bd5ab4891d4361e7ce694eaed1e147c07349b5f5430c12d7"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
