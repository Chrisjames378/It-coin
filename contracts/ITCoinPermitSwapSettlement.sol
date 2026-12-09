// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IUniswapV2RouterLike {
    function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external returns (uint256[] memory amounts);
}

/// @title IT Coin permit settlement
/// @notice Review and audit before deployment. This contract is intentionally limited to a configured V2-style router.
/// @dev The permit, token pull, router approval, and swap occur in one transaction. A revert rolls back all of them.
contract ITCoinPermitSwapSettlement is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public immutable inputToken;
    address public immutable router;

    error InvalidPath();
    error InvalidRecipient();
    error InvalidRouter();
    error InvalidToken();

    constructor(address inputToken_, address router_) {
        if (inputToken_ == address(0)) revert InvalidToken();
        if (router_ == address(0)) revert InvalidRouter();
        inputToken = inputToken_;
        router = router_;
    }

    function permitAndSwapExactTokensForTokens(
        address owner,
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address recipient,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant returns (uint256[] memory amounts) {
        if (owner == address(0) || recipient == address(0)) revert InvalidRecipient();
        if (path.length < 2 || path[0] != inputToken) revert InvalidPath();

        IERC20Permit(inputToken).permit(owner, address(this), amountIn, deadline, v, r, s);
        IERC20(inputToken).safeTransferFrom(owner, address(this), amountIn);
        IERC20(inputToken).forceApprove(router, amountIn);
        amounts = IUniswapV2RouterLike(router).swapExactTokensForTokens(amountIn, amountOutMin, path, recipient, deadline);
        IERC20(inputToken).forceApprove(router, 0);
    }
}
