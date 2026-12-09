// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @title IT Coin
/// @notice Fixed-supply ERC-20 with ERC-2612 gasless approvals.
/// @dev Review, test, and audit before any mainnet deployment.
contract ITCoin is ERC20, ERC20Permit {
    constructor(uint256 supplyWholeTokens)
        ERC20("IT Coin", "IT")
        ERC20Permit("IT Coin")
    {
        require(supplyWholeTokens > 0, "supply is zero");
        _mint(msg.sender, supplyWholeTokens * 10 ** decimals());
    }
}
