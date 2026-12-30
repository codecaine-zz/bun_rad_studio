# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.21"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.21/bun-rad-studio-v1.6.21-macos-arm64.tar.gz"
      sha256 "3fa6fe787b34d59a81a7e0c572156134b8db869eafbf309b811c7b2799166b26"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.21/bun-rad-studio-v1.6.21-macos-x64.tar.gz"
      sha256 "85cd7c400fb49fd269dbd64b8ce39d15a061c0227eea3b89eefa0a287fb9b63b"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.21/bun-rad-studio-v1.6.21-linux-arm64.tar.gz"
      sha256 "129d48426bc6e559c3628d5fe30e12b2985e0f5ab4f9063042552d2ea72ed072"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.21/bun-rad-studio-v1.6.21-linux-x64.tar.gz"
      sha256 "834beb3e1964f306dce2bded48ecca84dd35670bcac2bbd9ae3a005dc119ee3c"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
