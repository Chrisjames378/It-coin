import { expect } from "chai";
import { ethers } from "hardhat";

describe("ItCoin", function () {
  const CAP = ethers.parseUnits("1000000", 18);

  async function deployFixture() {
    const [, admin, minter, pauser, user] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ItCoin");
    const token = await Factory.deploy("It Coin", "IT", CAP, admin.address);
    await token.waitForDeployment();

    const MINTER_ROLE = await token.MINTER_ROLE();
    const PAUSER_ROLE = await token.PAUSER_ROLE();
    await token.connect(admin).grantRole(MINTER_ROLE, minter.address);
    await token.connect(admin).grantRole(PAUSER_ROLE, pauser.address);

    return { token, admin, minter, pauser, user, MINTER_ROLE, PAUSER_ROLE };
  }

  it("assigns cap and admin roles accurately", async function () {
    const { token, admin, MINTER_ROLE, PAUSER_ROLE } = await deployFixture();
    const DEFAULT_ADMIN_ROLE = await token.DEFAULT_ADMIN_ROLE();

    expect(await token.cap()).to.equal(CAP);
    expect(await token.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.be.true;
    expect(await token.hasRole(MINTER_ROLE, admin.address)).to.be.true;
    expect(await token.hasRole(PAUSER_ROLE, admin.address)).to.be.true;
  });

  it("rejects zero admin address", async function () {
    const Factory = await ethers.getContractFactory("ItCoin");
    await expect(
      Factory.deploy("It Coin", "IT", CAP, ethers.ZeroAddress)
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");
  });

  it("enforces ERC20Capped on mint", async function () {
    const { token, minter, user } = await deployFixture();
    await expect(
      token.connect(minter).mint(user.address, CAP + 1n)
    ).to.be.revertedWithCustomError(token, "ERC20ExceededCap");
  });

  it("blocks transfers while paused and restores after unpause", async function () {
    const { token, minter, pauser, user } = await deployFixture();
    const amount = ethers.parseUnits("100", 18);

    await token.connect(minter).mint(user.address, amount);
    await token.connect(pauser).pause();

    await expect(
      token.connect(user).transfer(pauser.address, amount)
    ).to.be.revertedWithCustomError(token, "EnforcedPause");

    await token.connect(pauser).unpause();
    await expect(token.connect(user).transfer(pauser.address, amount))
      .to.emit(token, "Transfer");
  });

  it("supports holder burn", async function () {
    const { token, minter, user } = await deployFixture();
    const amount = ethers.parseUnits("250", 18);

    await token.connect(minter).mint(user.address, amount);
    await token.connect(user).burn(ethers.parseUnits("50", 18));

    expect(await token.balanceOf(user.address)).to.equal(ethers.parseUnits("200", 18));
  });
});
